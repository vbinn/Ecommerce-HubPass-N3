'use strict';
/** Sơ đồ mặt bằng khu học chung: bàn và ghế, ghế nào đang bận, giữ đúng ghế khách chọn hoặc tự xếp. */
const clock = require('../clock');
const db = require('../db');
const availability = require('./availability');
const { BusinessError, ConflictError } = require('./common');

/** Mặt bằng 100 chỗ. kind: bar (dọc cửa kính), long (bàn dài học chung), cafe (bàn 4 chỗ). Mọi ghế dùng chung cho đặt theo giờ và combo. */
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i + 1));
const table = (kind, name, n) => ({ name, kind, seats: range(n, (i) => `${name}-${i}`) });
const PLAN = [
  { name: 'W-T', kind: 'bar', seats: range(10, (i) => `W${i}`) },
  { name: 'W-P', kind: 'bar', seats: range(10, (i) => `W${i + 10}`) },
  ...range(4, (i) => table('long', `L${i}`, 10)),
  ...range(10, (i) => table('cafe', `T${i}`, 4)),
];
const ORDER = ['long', 'bar', 'cafe'];   // thứ tự khu khi hệ thống tự xếp

/** [{ name: 'L1', kind: 'long', seats: ['L1-1', …] }, …]. Sức chứa khác 100 thì bớt từ cuối, hoặc thêm bàn cafe. */
exports.layout = (room) => {
  const out = [];
  let left = room.capacity;
  for (let i = 0; left > 0; i++) {
    const t = PLAN[i] ?? table('cafe', `T${i - 5}`, 4), seats = t.seats.slice(0, left);
    out.push({ ...t, seats });
    left -= seats.length;
  }
  return out;
};
const allSeats = (room) => exports.layout(room).flatMap((r) => r.seats);

/** 'w1, L2-3' → ['W1', 'L2-3'] */
exports.parse = (text) => [...new Set(String(text || '').toUpperCase().split(',').map((x) => x.trim()).filter(Boolean))];
/** Ghế của một đơn đã lưu; [] nếu đơn chưa gắn ghế hoặc mang mã ghế của sơ đồ cũ. */
exports.saved = (room, text) => {
  const all = allSeats(room), list = exports.parse(text);
  return list.every((s) => all.includes(s)) ? list : [];
};

/** Ghế bận trong [start, end). Combo giữ ghế cả ngày. loose: số chỗ của đơn cũ không có ghế trên sơ đồ này. */
exports.taken = (room, start, end, { bookingId = null, comboId = null } = {}) => {
  const codes = new Set();
  let loose = 0;
  const add = (text, n) => {
    const list = exports.saved(room, text);
    if (list.length) list.forEach((s) => codes.add(s));
    else loose += n;
  };
  for (const b of availability.overlapping(room.id, start, end, 0, bookingId)) {
    if (b.scope === 'WHOLE') allSeats(room).forEach((s) => codes.add(s));
    else add(b.seat_codes, b.seats);
  }
  const combos = db.q("SELECT id, seat_codes FROM combo_orders WHERE use_date=? AND (status IN ('CONFIRMED','IN_USE') OR (status='PENDING_PAYMENT' AND expires_at>?))",
    [clock.localDateStr(start), clock.nowDb()]);
  for (const c of combos) if (c.id !== comboId) add(c.seat_codes, 1);
  return { codes, loose };
};

/** Số ghế còn trống suốt [start, end), tính cả đơn cũ chưa gắn ghế. */
exports.freeCount = (room, start, end) => {
  const { codes, loose } = exports.taken(room, start, end);
  return Math.max(0, allSeats(room).length - codes.size - loose);
};

/** Tự xếp n ghế: lần lượt bàn dài, bàn bar, bàn cafe; ưu tiên ghế liền nhau một phía bàn, rồi cùng bàn, cuối cùng là ghế trống bất kỳ. */
function autoPick(room, free, n) {
  const tables = exports.layout(room).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)), ok = (s) => free.has(s);
  const sides = tables.flatMap((t) => (t.kind === 'long' ? [t.seats.slice(0, 5), t.seats.slice(5)] : [t.seats]));
  for (const line of sides) for (let i = 0; i + n <= line.length; i++) if (line.slice(i, i + n).every(ok)) return line.slice(i, i + n);
  const one = tables.map((t) => t.seats.filter(ok)).find((s) => s.length >= n);
  return (one ?? tables.flatMap((t) => t.seats.filter(ok))).slice(0, n);
}

/** Trả về 'L1-1,L1-2'. Có wanted thì phải đúng các ghế đó. Gọi bên trong db.tx() để hai người không giữ cùng ghế. */
exports.assign = (room, start, end, n, wanted = [], exclude = {}) => {
  const all = allSeats(room), { codes, loose } = exports.taken(room, start, end, exclude);
  if (wanted.some((s) => !all.includes(s))) throw new BusinessError('Ghế không có trong sơ đồ. Vui lòng chọn lại.');
  if (wanted.length && wanted.length !== n) throw new BusinessError(`Vui lòng chọn đúng ${n} ghế.`);
  const busy = wanted.filter((s) => codes.has(s)), free = all.filter((s) => !codes.has(s));
  if (busy.length) throw new ConflictError(`Ghế ${busy.join(', ')} đã có người chọn. Vui lòng chọn ghế khác.`);
  if (free.length - loose < n) throw new ConflictError('Không còn đủ ghế trống trong suốt khung giờ này.');
  return (wanted.length ? all.filter((s) => wanted.includes(s)) : autoPick(room, new Set(free), n)).join(',');
};

/** Giữ ghế cũ nếu còn trống, nếu không thì xếp ghế khác (đổi lịch, khôi phục đơn hết hạn). */
exports.keepOrAssign = (room, start, end, n, current, exclude) => {
  const old = exports.saved(room, current), { codes } = exports.taken(room, start, end, exclude);
  const keep = old.length === n && old.every((s) => !codes.has(s));
  return exports.assign(room, start, end, n, keep ? old : [], exclude);
};

/** Khung giờ một combo giữ ghế: từ lúc mở cửa (hoặc bây giờ, nếu là hôm nay) tới lúc đóng cửa. */
exports.comboWindow = (day) => {
  const w = availability.dayWindow(day), now = clock.now();
  if (!w) throw new BusinessError('Cơ sở đóng cửa ngày này.');
  if (now >= w[1]) throw new BusinessError('Ngày này đã hết giờ phục vụ. Hãy chọn ngày khác.');
  return [now > w[0] ? now : w[0], w[1]];
};

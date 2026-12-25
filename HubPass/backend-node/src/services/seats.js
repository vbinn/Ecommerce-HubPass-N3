'use strict';
/** Sơ đồ ghế khu học chung: chia hàng, ghế nào đang bận, giữ đúng ghế khách chọn hoặc tự xếp. */
const clock = require('../clock');
const db = require('../db');
const availability = require('./availability');
const { BusinessError, ConflictError } = require('./common');

const PER_ROW = 10, HALF = PER_ROW / 2;                     // mỗi hàng 10 ghế, lối đi ở giữa
const rowName = (i) => (i >= 26 ? rowName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

/** [{ name: 'A', seats: ['A1', …, 'A10'] }, …] theo sức chứa của phòng */
exports.layout = (room) => Array.from({ length: Math.ceil(room.capacity / PER_ROW) }, (_, i) => ({
  name: rowName(i), seats: Array.from({ length: Math.min(PER_ROW, room.capacity - i * PER_ROW) }, (_unused, k) => `${rowName(i)}${k + 1}`),
}));
const allSeats = (room) => exports.layout(room).flatMap((r) => r.seats);

/** 'a1, A2' → ['A1', 'A2'] */
exports.parse = (text) => [...new Set(String(text || '').toUpperCase().split(',').map((x) => x.trim()).filter(Boolean))];

/** Ghế bận trong [start, end). Combo giữ ghế cả ngày. loose: số chỗ của đơn cũ chưa gắn ghế. */
exports.taken = (room, start, end, { bookingId = null, comboId = null } = {}) => {
  const codes = new Set();
  let loose = 0;
  const add = (text, n) => {
    const list = exports.parse(text);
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

/** Tự xếp n ghế: ưu tiên liền nhau cùng một dãy bàn, rồi cùng hàng, cuối cùng là ghế trống bất kỳ. */
function autoPick(room, free, n) {
  const rows = exports.layout(room).map((r) => r.seats), ok = (s) => free.has(s);
  for (const lines of [rows.flatMap((r) => [r.slice(0, HALF), r.slice(HALF)]), rows]) {
    for (const line of lines) {
      for (let i = 0; i + n <= line.length; i++) if (line.slice(i, i + n).every(ok)) return line.slice(i, i + n);
    }
  }
  return rows.flat().filter(ok).slice(0, n);
}

/** Trả về 'A1,A2'. Có wanted thì phải đúng các ghế đó. Gọi bên trong db.tx() để hai người không giữ cùng ghế. */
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
  const old = exports.parse(current), all = allSeats(room), { codes } = exports.taken(room, start, end, exclude);
  const keep = old.length === n && old.every((s) => all.includes(s) && !codes.has(s));
  return exports.assign(room, start, end, n, keep ? old : [], exclude);
};

/** Khung giờ một combo giữ ghế: từ lúc mở cửa (hoặc bây giờ, nếu là hôm nay) tới lúc đóng cửa. */
exports.comboWindow = (day) => {
  const w = availability.dayWindow(day), now = clock.now();
  if (!w) throw new BusinessError('Cơ sở đóng cửa ngày này.');
  if (now >= w[1]) throw new BusinessError('Ngày này đã hết giờ phục vụ. Hãy chọn ngày khác.');
  return [now > w[0] ? now : w[0], w[1]];
};

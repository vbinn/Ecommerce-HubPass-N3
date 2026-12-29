'use strict';
/** Hàm dùng chung cho các route. */
const clock = require('../clock');
const db = require('../db');
const { cur, flash } = require('../context');
const { abort, redirect } = require('../http');
const { round, round1, toFloat, toInt, ValueError } = require('../py');
const { BusinessError } = require('../services/common');
const seatMap = require('../services/seats');

exports.DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
exports.PHONE_RE = /^[0-9+ ]{9,14}$/;
const attempt = (fn, msg) => { try { return fn(); } catch (e) { if (e instanceof ValueError) throw new BusinessError(msg); throw e; } };

/** ('2026-12-20', '09:00', '2') → [start, end] UTC. Ném BusinessError nếu sai định dạng. */
exports.parseRange = (day, start, hours) => {
  if (!exports.DATE_RE.test(day || '') || !/^\d{2}:\d{2}$/.test(start || '')) throw new BusinessError('Vui lòng chọn ngày và giờ bắt đầu hợp lệ.');
  const h = attempt(() => { clock.parseDay(day); return toFloat(hours || 1); }, 'Ngày hoặc thời lượng không hợp lệ.');
  if (h <= 0 || h > 24) throw new BusinessError('Thời lượng không hợp lệ.');
  const s = attempt(() => clock.parseLocal(day, start), 'Giờ bắt đầu không hợp lệ.');
  return [s, s.plus(round(h * 60) * clock.MIN)];
};

/** Đọc số nguyên từ query/form; sai định dạng thì dùng mặc định, rồi giới hạn trong [lo, hi]. */
exports.intArg = (src, name, def = 0, lo = null, hi = null) => {
  let v = def;
  try { v = toInt(src.get(name) || def); } catch { /* giữ mặc định */ }
  if (lo !== null) v = Math.max(lo, v);
  if (hi !== null) v = Math.min(hi, v);
  return v;
};

exports.getRoom = (id) => {
  const r = db.q1('SELECT r.*, t.name AS type_name, t.booking_mode, t.price_per_hour, t.whole_price_per_hour, t.capacity AS type_capacity '
    + 'FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.id=?', [id]);
  if (!r || r.status === 'HIDDEN') abort(404);
  return r;
};
/** [scope, số ghế] theo cách đặt của phòng */
exports.scopeFor = (room, args) => {
  if (room.booking_mode !== 'SEAT') return ['ROOM', 0];
  if (args.get('scope') === 'WHOLE') return ['WHOLE', room.capacity];
  const picked = seatMap.parse(args.get('seat_codes')).length;   // đã chọn trên sơ đồ thì số ghế tính theo sơ đồ
  if (picked) return ['SEATS', picked];
  return ['SEATS', exports.intArg(args, 'seats', exports.intArg(args, 'people', 1, 1), 1, room.capacity)];
};

const isLocal = (u) => u.startsWith('/') && !u.startsWith('//') && !u.includes('\\');
/** Chỉ chuyển hướng trong trang, chống open redirect. */
exports.safeNext = (def = '/') => { const n = cur().values.get('next') || ''; return isLocal(n) ? n : def; };
exports.isLocal = isLocal;
exports.back = (def) => redirect(cur().headers.referer || def);

/** Chạy fn; lỗi nghiệp vụ thì hiện thông báo và trả về onError(). */
exports.guard = (fn, onError) => {
  try { return fn(); }
  catch (e) {
    if (!(e instanceof BusinessError)) throw e;
    flash(e.message, 'error');
    return onError();
  }
};

/** Các ô "qty_<mã món>" trong form → [[mã món, số lượng], ...] */
exports.qtyLines = (form) => form.items().filter(([k, v]) => /^qty_\d+$/.test(k) && /^\d{1,6}$/.test(v.trim()) && +v > 0).map(([k, v]) => [+k.slice(4), +v]);

/** {mã phòng: [điểm trung bình, số đánh giá]} */
exports.ratingMap = () => Object.fromEntries(
  db.q("SELECT room_id, AVG(rating) a, COUNT(*) n FROM reviews WHERE status='VISIBLE' GROUP BY room_id").map((r) => [r.room_id, [round1(r.a), r.n]]));

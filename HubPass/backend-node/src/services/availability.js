'use strict';
/** Lịch trống, chống trùng lịch, sổ sức chứa phòng 100 chỗ. */
const clock = require('../clock');
const db = require('../db');
const settings = require('./settings');
const { BusinessError, ConflictError } = require('./common');

// Đơn chiếm chỗ: đã xác nhận/đang dùng, hoặc đang giữ chỗ chưa hết hạn.
const BLOCKING = "(b.status IN ('CONFIRMED','IN_USE') OR (b.status='PENDING_PAYMENT' AND b.expires_at > :now))";
const EFF_END = 'CASE WHEN b.pending_end_at IS NOT NULL AND b.pending_expires_at > :now THEN b.pending_end_at ELSE b.end_at END';
const minDt = (a, b) => (a < b ? a : b), maxDt = (a, b) => (a > b ? a : b);

/** [mở cửa, đóng cửa] dạng UTC cho ngày 'YYYY-MM-DD'; null nếu là ngày đóng cửa. */
exports.dayWindow = (day) => {
  if (db.q1('SELECT 1 FROM closed_dates WHERE day=?', [day])) return null;
  return [clock.parseLocal(day, settings.get('open_time')), clock.parseLocal(day, settings.get('close_time'))];
};
exports.closedReason = (day) => {
  const r = db.q1('SELECT reason FROM closed_dates WHERE day=?', [day]);
  return r ? r.reason || 'Cơ sở đóng cửa' : null;
};

exports.validateWindow = (start, end, { skipNotice = false } = {}) => {
  const now = clock.now(), step = settings.getInt('slot_minutes');
  if (end <= start) throw new BusinessError('Giờ kết thúc phải sau giờ bắt đầu.');
  const mins = (end - start) / clock.MIN;
  if (mins % step || clock.toLocal(start).minute % step) throw new BusinessError(`Thời gian đặt phải theo bước ${step} phút.`);
  if (mins < settings.getInt('min_hours') * 60) throw new BusinessError(`Thời lượng tối thiểu ${settings.getInt('min_hours')} giờ.`);
  if (mins > settings.getInt('max_hours') * 60) throw new BusinessError(`Thời lượng tối đa ${settings.getInt('max_hours')} giờ.`);
  const day = clock.localDateStr(start);
  if (clock.localDateStr(end.minus(1000)) !== day) throw new BusinessError('Không đặt xuyên qua nửa đêm.');
  const w = exports.dayWindow(day);
  if (!w) throw new BusinessError(`Ngày ${clock.fmtDate(start)} cơ sở đóng cửa: ${exports.closedReason(day)}.`);
  if (start < w[0] || end > w[1]) throw new BusinessError(`Chỉ nhận đặt trong giờ mở cửa ${settings.get('open_time')}–${settings.get('close_time')}.`);
  const notice = settings.getInt('min_notice_minutes');
  if (!skipNotice && start < now.plus(notice * clock.MIN)) throw new BusinessError(`Cần đặt trước giờ bắt đầu ít nhất ${notice} phút.`);
  const adv = settings.getInt('advance_days');
  if (start > now.plus(adv * clock.DAY)) throw new BusinessError(`Chỉ nhận đặt trước tối đa ${adv} ngày.`);
};

function overlapping(roomId, start, end, bufferMin, excludeId = null) {
  const buf = bufferMin * clock.MIN;
  const args = { room: roomId, now: clock.nowDb(), e: clock.toDb(end.plus(buf)), s: clock.toDb(start.minus(buf)) };
  let sql = `SELECT b.*, (${EFF_END}) AS eff_end FROM bookings b WHERE b.room_id=:room AND ${BLOCKING} AND b.start_at < :e AND (${EFF_END}) > :s`;
  if (excludeId) { sql += ' AND b.id != :ex'; args.ex = excludeId; }
  return db.q(sql, args);
}

exports.overlapping = overlapping;

exports.combosSold = (day) => db.val("SELECT COUNT(*) FROM combo_orders WHERE use_date=? AND (status IN ('CONFIRMED','IN_USE','COMPLETED') "
  + "OR (status='PENDING_PAYMENT' AND expires_at > ?))", [day, clock.nowDb()], 0);

/** Số ghế combo đang giữ trong ngày (combo giữ ghế cả ngày; đã check-out thì nhả ghế). */
const combosHeld = (day) => db.val("SELECT COUNT(*) FROM combo_orders WHERE use_date=? AND (status IN ('CONFIRMED','IN_USE') "
  + "OR (status='PENDING_PAYMENT' AND expires_at > ?))", [day, clock.nowDb()], 0);

const seatsAt = (rows, ts, te) => rows.reduce((n, r) => n + (r.scope === 'SEATS' && r.start_at < te && r.eff_end > ts ? r.seats : 0), 0);

/** Số ghế đặt theo giờ lớn nhất tại mọi thời điểm trong [start, end). */
exports.hallSeatsPeak = (roomId, start, end, excludeId = null) => {
  const rows = overlapping(roomId, start, end, 0, excludeId), step = settings.getInt('slot_minutes') * clock.MIN;
  let peak = 0;
  for (let t = start; t < end; t = t.plus(step)) peak = Math.max(peak, seatsAt(rows, clock.toDb(t), clock.toDb(t.plus(step))));
  return peak;
};
exports.wholeHallExists = (roomId, start, end, excludeId = null) => overlapping(roomId, start, end, 0, excludeId).some((r) => r.scope === 'WHOLE');

/** Ném ConflictError nếu không thể đặt. Gọi bên trong db.tx() để chống đặt đồng thời. */
exports.checkAvailable = (room, start, end, scope = 'ROOM', seats = 0, excludeId = null) => {
  if (room.status !== 'ACTIVE') throw new ConflictError('Phòng đang bảo trì hoặc tạm ngưng nhận đặt.');
  const rt = db.q1('SELECT * FROM room_types WHERE id=?', [room.type_id]), buf = settings.getInt('buffer_minutes');
  if (rt.booking_mode === 'SEAT') {
    if (scope === 'SEATS') {
      if (seats < 1 || seats > room.capacity) throw new BusinessError(`Số ghế phải từ 1 đến ${room.capacity}.`);
      if (exports.wholeHallExists(room.id, start, end, excludeId)) throw new ConflictError('Khung giờ này phòng đã được thuê nguyên phòng.');
      const left = exports.hallSeatsLeft(room, start, end, excludeId);
      if (seats > left) throw new ConflictError(left ? `Không đủ chỗ: khung giờ này chỉ còn ${left} ghế trống.` : 'Khung giờ này đã kín chỗ.');
    } else if (scope === 'WHOLE') {
      const h = settings.getInt('whole_hall_min_notice_hours');
      if (start < clock.now().plus(h * clock.HOUR)) throw new BusinessError(`Thuê nguyên phòng cần đặt trước ít nhất ${h} giờ.`);
      if (overlapping(room.id, start, end, buf, excludeId).length) throw new ConflictError('Khung giờ này đã có người đặt phòng.');
      if (exports.combosSold(clock.localDateStr(start))) throw new ConflictError('Ngày này đã bán combo chỗ ngồi, không thể thuê nguyên phòng.');
    } else throw new BusinessError('Phòng này đặt theo ghế hoặc thuê nguyên phòng.');
    return;
  }
  if (scope !== 'ROOM') throw new BusinessError('Phòng này chỉ đặt nguyên phòng.');
  if (seats && seats > room.capacity) throw new BusinessError(`Phòng chứa tối đa ${room.capacity} người.`);
  if (overlapping(room.id, start, end, buf, excludeId).length) {
    throw new ConflictError('Khung giờ này đã có người đặt (hoặc đang được giữ chỗ). Vui lòng chọn giờ khác.');
  }
};
exports.isAvailable = (room, start, end, scope = 'ROOM', seats = 0) => {
  try { exports.checkAvailable(room, start, end, scope, seats); return true; }
  catch (e) { if (e instanceof BusinessError) return false; throw e; }
};
exports.isAvailableForBoard = (room, start, end) => !overlapping(room.id, start, end, settings.getInt('buffer_minutes')).length;

/** Đặt theo giờ và combo dùng chung toàn bộ sức chứa của phòng. */
const hallSeatsLeft = exports.hallSeatsLeft = (room, start, end, excludeId = null) => (exports.wholeHallExists(room.id, start, end, excludeId) ? 0
  : Math.max(0, room.capacity - combosHeld(clock.localDateStr(start)) - exports.hallSeatsPeak(room.id, start, end, excludeId)));

/** Các slot trong ngày: [{start, end, state, left}], state: free|busy|past|closed. */
exports.timeline = (room, day) => {
  const w = exports.dayWindow(day);
  if (!w) return [];
  const rt = db.q1('SELECT * FROM room_types WHERE id=?', [room.type_id]);
  const step = settings.getInt('slot_minutes') * clock.MIN, buf = settings.getInt('buffer_minutes') * clock.MIN;
  const minStart = clock.now().plus(settings.getInt('min_notice_minutes') * clock.MIN), pool = rt.booking_mode === 'SEAT' ? room.capacity - combosHeld(day) : 0;
  const rows = overlapping(room.id, w[0], w[1], 0), out = [];
  for (let t = w[0]; t < w[1]; t = t.plus(step)) {
    const te = t.plus(step), item = { start: clock.toLocal(t).strftime('%H:%M'), end: clock.toLocal(te).strftime('%H:%M'), left: null };
    if (room.status !== 'ACTIVE') item.state = 'closed';
    else if (t < minStart) item.state = 'past';
    else if (rt.booking_mode === 'SEAT') {
      const ts = clock.toDb(t), tes = clock.toDb(te);
      const whole = rows.some((r) => r.scope === 'WHOLE' && r.start_at < tes && r.eff_end > ts);
      item.left = whole ? 0 : Math.max(0, pool - seatsAt(rows, ts, tes));
      item.state = item.left > 0 ? 'free' : 'busy';
    } else {
      const ts = clock.toDb(t.minus(buf)), tes = clock.toDb(te.plus(buf));
      item.state = rows.some((r) => r.start_at < tes && r.eff_end > ts) ? 'busy' : 'free';
    }
    out.push(item);
  }
  return out;
};

/** Bảng giờ trang chủ: mỗi loại phòng × mỗi giờ → số phòng/ghế còn trống. Trả về [nhãn giờ, các dòng]. */
exports.dayBoard = (day) => {
  const w = exports.dayWindow(day);
  if (!w) return [[], []];
  const now = clock.now(), hours = [];
  for (let t = w[0]; t < w[1]; t = t.plus(clock.HOUR)) hours.push(t);
  const rows = db.q('SELECT * FROM room_types ORDER BY capacity DESC').map((rt) => {
    const rooms = db.q("SELECT * FROM rooms WHERE type_id=? AND status='ACTIVE'", [rt.id]);
    const cells = hours.map((h) => {
      const e = minDt(h.plus(clock.HOUR), w[1]), s = maxDt(h, now);
      if (e <= now) return { state: 'past', n: 0 };
      let n, total;
      if (rt.booking_mode === 'SEAT') {
        n = rooms.reduce((a, r) => a + hallSeatsLeft(r, s, e), 0);
        total = rooms.reduce((a, r) => a + r.capacity, 0);
      } else {
        n = rooms.filter((r) => exports.isAvailableForBoard(r, s, e)).length;
        total = rooms.length;
      }
      return { state: n > total / 2 ? 'free' : n > 0 ? 'few' : 'busy', n };
    });
    return { type: rt, cells, count: rooms.length };
  });
  return [hours.map((h) => clock.toLocal(h).strftime('%H')), rows];
};

'use strict';
/** Mã xác thực + QR, check-in/check-out, nhật ký ra vào, thiết bị IoT mô phỏng. */
const clock = require('../clock');
const db = require('../db');
const audit = require('./audit');
const bookings = require('./bookings');
const loyalty = require('./loyalty');
const notify = require('./notify');
const payments = require('./payments');
const pricing = require('./pricing');
const settings = require('./settings');
const { BusinessError, genCode, roundK } = require('./common');

const QR_PREFIX = 'HUBPASS:';
exports.qrPayload = (code) => QR_PREFIX + code;
function normalize(raw) {
  const s = String(raw ?? '').trim().toUpperCase().replaceAll(' ', '');
  return s.startsWith(QR_PREFIX) ? s.slice(QR_PREFIX.length) : s;
}

// ---------- cấp / thu hồi mã ----------
function insertCode(vals) {
  let code;
  do code = genCode('', 8); while (db.q1('SELECT 1 FROM access_codes WHERE code=?', [code]));
  db.insert('access_codes', { code, status: 'ACTIVE', created_at: clock.nowDb(), ...vals });
  return code;
}
const MAX_BOOKING_EARLY_MINUTES = 10;

// Mã cũ hoặc mã sau đổi lịch có thể mở sớm hơn giới hạn F16.
function bookingValidFrom(startAt, storedFrom) {
  const minutes = Math.min(settings.getInt('checkin_early_minutes'), MAX_BOOKING_EARLY_MINUTES);
  const earliest = clock.toDb(startAt.minus(minutes * clock.MIN));
  return storedFrom > earliest ? storedFrom : earliest;
}

function issue(kind, id, from, until) {
  exports.revokeFor(kind, id, 'Cấp mã mới');
  return insertCode({
    [kind === 'booking' ? 'booking_id' : 'combo_order_id']: id,
    valid_from: kind === 'booking' ? bookingValidFrom(from)
      : clock.toDb(from.minus(settings.getInt('checkin_early_minutes') * clock.MIN)),
    valid_until: clock.toDb(until.plus(settings.getInt('code_after_end_minutes') * clock.MIN)),
  });
}
exports.issueForBooking = (b) => issue('booking', b.id, clock.fromDb(b.start_at), clock.fromDb(b.end_at));
exports.issueForCombo = (c) => issue('combo', c.id, clock.parseLocal(c.use_date, settings.get('open_time')), clock.parseLocal(c.use_date, settings.get('close_time')));

const col = (kind) => (kind === 'booking' ? 'booking_id' : 'combo_order_id');
exports.revokeFor = (kind, id, reason) => db.x(
  `UPDATE access_codes SET status='REVOKED', revoked_at=?, revoke_reason=? WHERE ${col(kind)}=? AND status='ACTIVE'`, [clock.nowDb(), reason, id]);
exports.activeCode = (kind, id) => {
  const ac = db.q1(`SELECT * FROM access_codes WHERE ${col(kind)}=? AND status='ACTIVE' ORDER BY id DESC LIMIT 1`, [id]);
  if (ac && kind === 'booking') {
    const startAt = db.val('SELECT start_at FROM bookings WHERE id=?', [id]);
    ac.valid_from = bookingValidFrom(clock.fromDb(startAt), ac.valid_from);
  }
  return ac;
};

// Chỉ ghi lý do định sẵn vào nhật ký, không ghi dữ liệu khách nhập.
exports.bookingReissueReasons = Object.freeze(['Khách mất mã', 'Khách mất vé tại quầy', 'Khách báo lộ mã', 'Lý do khác']);

function normalizedName(value) {
  return String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('vi');
}

function normalizedPhone(value) {
  const phone = String(value ?? '').replace(/[\s().-]/gu, '').replace(/^\+84/, '0');
  return /^\+?\d{9,14}$/.test(phone) ? phone : '';
}

function verifyBookingCustomer(b, identity) {
  const name = normalizedName(identity?.name);
  const phone = normalizedPhone(identity?.phone);
  if (!name || !phone) throw new BusinessError('Vui lòng nhập đủ họ tên và số điện thoại hợp lệ.');
  const customer = b.channel === 'WALK_IN'
    ? { full_name: b.customer_name, phone: b.customer_phone }
    : db.q1('SELECT full_name, phone FROM users WHERE id=?', [b.user_id]);
  if (!customer || name !== normalizedName(customer.full_name) || phone !== normalizedPhone(customer.phone)) {
    throw new BusinessError('Không thể xác minh thông tin khách hàng. Mã cũ được giữ nguyên.');
  }
}

function recordReissue(kind, id, staff, reason, code) {
  audit.log('access.reissue', kind, id, { reason, actor: staff });
  log({ [kind === 'booking' ? 'bid' : 'cid']: id, action: 'REISSUE', reason, staff });
  return code;
}

exports.reissue = (kind, id, staff, reason = 'Khách mất mã', identity) => {
  const invalid = 'Chỉ cấp lại mã cho đơn đã thanh toán và còn hiệu lực.';
  if (kind === 'combo') {
    const combo = db.q1('SELECT * FROM combo_orders WHERE id=?', [id]);
    if (!combo || !['CONFIRMED', 'IN_USE'].includes(combo.status)) throw new BusinessError(invalid);
    return recordReissue(kind, id, staff, reason, exports.issueForCombo(combo));
  }
  return db.tx(() => {
    const b = db.q1('SELECT * FROM bookings WHERE id=?', [id]);
    if (!b || !['CONFIRMED', 'IN_USE'].includes(b.status) || b.payment_status !== 'PAID') {
      throw new BusinessError(invalid);
    }
    verifyBookingCustomer(b, identity);
    if (!exports.bookingReissueReasons.includes(reason)) throw new BusinessError('Vui lòng chọn lý do cấp lại mã.');
    // Giữ cửa sổ hiệu lực của mã hiện tại, kể cả giới hạn 10 phút cho mã cũ.
    const current = exports.activeCode('booking', id);
    if (!current || clock.nowDb() > current.valid_until) throw new BusinessError(invalid);
    exports.revokeFor('booking', id, 'Cấp mã mới');
    const code = insertCode({ booking_id: id, valid_from: current.valid_from, valid_until: current.valid_until });
    return recordReissue('booking', id, staff, reason, code);
  });
};

// ---------- nhật ký ----------
function log({ ac = null, bid = null, cid = null, action, result = 'OK', reason, staff = null, device = null, people = null }) {
  db.insert('checkin_logs', { access_code_id: ac?.id, booking_id: bid, combo_order_id: cid, action, result, reason, staff_id: staff?.id,
    device_id: device?.id, people, at: clock.nowDb() });
}

// ---------- sức chứa phòng 100 chỗ ----------
exports.hallRoom = () => db.q1("SELECT r.* FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE t.booking_mode='SEAT' ORDER BY r.id LIMIT 1");
exports.hallStatus = () => {
  const room = exports.hallRoom();
  if (!room) return { capacity: 0, seats_in_use: 0, combos_in_use: 0, whole: false, free: 0 };
  const seats = db.val("SELECT COALESCE(SUM(people),0) FROM bookings WHERE room_id=? AND status='IN_USE' AND scope='SEATS'", [room.id], 0);
  const whole = db.val("SELECT COUNT(*) FROM bookings WHERE room_id=? AND status='IN_USE' AND scope='WHOLE'", [room.id], 0) > 0;
  const combos = db.val("SELECT COUNT(*) FROM combo_orders WHERE status='IN_USE'", [], 0);
  return { capacity: room.capacity, seats_in_use: seats, combos_in_use: combos, whole, free: whole ? 0 : Math.max(0, room.capacity - seats - combos), room };
};

// ---------- check-in ----------
exports.checkIn = (raw, staff = null, device = null, people = null) => {
  const code = normalize(raw);
  const ac = code ? db.q1('SELECT * FROM access_codes WHERE code=?', [code]) : null;
  if (!ac) {
    log({ action: 'CHECKIN', result: 'DENIED', reason: `Mã không tồn tại: ${code.slice(0, 12)}`, staff, device });
    throw new BusinessError('Mã không tồn tại. Vui lòng kiểm tra lại.');
  }
  const now = clock.now();
  const deny = (reason) => {
    log({ ac, bid: ac.booking_id, cid: ac.combo_order_id, action: 'CHECKIN', result: 'DENIED', reason, staff, device });
    throw new BusinessError(reason);
  };
  const denied = db.val("SELECT COUNT(*) FROM checkin_logs WHERE access_code_id=? AND result='DENIED' AND at>?", [ac.id, clock.toDb(now.minus(10 * clock.MIN))], 0);
  if (denied >= 5) deny('Mã bị tạm khóa do quét sai nhiều lần. Vui lòng liên hệ lễ tân.');
  if (ac.status !== 'ACTIVE') deny('Mã đã bị thu hồi hoặc không còn hiệu lực.');
  const windowCheck = (validFrom = ac.valid_from) => {
    if (clock.toDb(now) < validFrom) deny(`Chưa đến giờ. Check-in mở từ ${clock.fmtTime(validFrom)}.`);
    if (clock.toDb(now) > ac.valid_until) deny('Mã đã hết hiệu lực (quá giờ sử dụng).');
  };
  const c = { ac, now, staff, device, people, deny, windowCheck };
  return ac.booking_id ? checkInBooking(c) : checkInCombo(c);
};

function checkInBooking({ ac, now, staff, device, people, deny, windowCheck }) {
  const b = db.q1('SELECT * FROM bookings WHERE id=?', [ac.booking_id]);
  if (b.status !== 'CONFIRMED') {
    deny({ IN_USE: `Đơn đã check-in lúc ${clock.fmtTime(b.checkin_at)}.`, COMPLETED: 'Đơn đã hoàn tất.', NO_SHOW: 'Đơn đã bị đánh dấu vắng mặt.',
      PENDING_PAYMENT: 'Đơn chưa thanh toán.', EXPIRED: 'Đơn đã hết hạn thanh toán.', CANCELLED_BY_CUSTOMER: 'Đơn đã bị hủy.',
      CANCELLED_BY_FACILITY: 'Đơn đã bị cơ sở hủy.' }[b.status] || 'Đơn không hợp lệ.');
  }
  if (b.payment_status !== 'PAID') deny('Đơn chưa thanh toán đủ.');
  const room = db.q1('SELECT * FROM rooms WHERE id=?', [b.room_id]);
  if (room.status !== 'ACTIVE') deny('Phòng đang bảo trì, vui lòng gặp lễ tân để đổi phòng.');
  if (device && device.room_id !== b.room_id) deny('Mã này không dành cho phòng này.');
  windowCheck(bookingValidFrom(clock.fromDb(b.start_at), ac.valid_from));
  const n = people || b.people;
  if (b.scope === 'SEATS') {
    if (n < 1 || n > b.seats) deny(`Số người phải từ 1 đến ${b.seats} (số ghế đã đặt).`);
    const hs = exports.hallStatus();
    if (hs.whole || hs.free < n) deny('Khu học đang đủ chỗ, vui lòng chờ lễ tân sắp xếp.');
  }
  db.x("UPDATE bookings SET status='IN_USE', checkin_at=?, people=? WHERE id=?", [clock.toDb(now), n, b.id]);
  log({ ac, bid: b.id, action: 'CHECKIN', reason: 'Check-in thành công', staff, device, people: n });
  return { kind: 'booking', id: b.id, code: b.code, room: room.name + (b.seat_codes ? ` · ghế ${b.seat_codes.replaceAll(',', ', ')}` : ''), end_at: b.end_at, name: b.customer_name };
}

function checkInCombo({ ac, now, staff, device, deny, windowCheck }) {
  const c = db.q1('SELECT * FROM combo_orders WHERE id=?', [ac.combo_order_id]);
  if (c.status !== 'CONFIRMED') deny(c.status === 'IN_USE' ? 'Combo đã check-in.' : 'Combo không ở trạng thái sẵn sàng sử dụng.');
  if (c.use_date !== clock.localToday()) deny(`Combo chỉ dùng được trong ngày ${c.use_date}.`);
  windowCheck();
  const hs = exports.hallStatus();
  if (hs.whole || hs.free < 1) deny('Khu học chung đang đủ chỗ.');
  db.x("UPDATE combo_orders SET status='IN_USE', checkin_at=? WHERE id=?", [clock.toDb(now), c.id]);
  log({ ac, cid: c.id, action: 'CHECKIN', reason: 'Check-in combo', staff, device, people: 1 });
  return { kind: 'combo', id: c.id, code: c.code, room: `Khu học chung${c.seat_codes ? ` · ghế ${c.seat_codes}` : ''}`, name: c.customer_name, drink: true };
}

// ---------- check-out ----------
/** [phụ phí, số phút quá giờ] */
exports.overtimeFee = (b, now = clock.now()) => {
  const over = (now - clock.fromDb(b.end_at)) / clock.MIN;
  if (over <= settings.getInt('overtime_grace_minutes')) return [0, 0];
  const block = settings.getInt('overtime_block_minutes'), blocks = Math.ceil(over / block);
  const rt = db.q1('SELECT rt.* FROM room_types rt JOIN rooms r ON r.type_id=rt.id WHERE r.id=?', [b.room_id]);
  const fee = roundK((pricing.hourlyRate(rt, b.scope, b.seats) * settings.getFloat('overtime_multiplier') * blocks * block) / 60, settings.getInt('round_to'));
  return [fee, Math.trunc(over)];
};

exports.checkOut = (bookingId, staff = null) => {
  const b = db.q1('SELECT * FROM bookings WHERE id=?', [bookingId]);
  if (!b || b.status !== 'IN_USE') throw new BusinessError('Chỉ check-out được đơn đang sử dụng.');
  const now = clock.now(), [fee, over] = exports.overtimeFee(b, now);
  return db.tx(() => {
    db.x("UPDATE bookings SET status='COMPLETED', checkout_at=?, surcharge_amount=?, surcharge_paid=? WHERE id=?", [clock.toDb(now), fee, fee ? 0 : 1, bookingId]);
    bookings.closePendingExtension(b);
    exports.revokeFor('booking', bookingId, 'Đã check-out');
    log({ bid: bookingId, action: 'CHECKOUT', reason: fee ? `Quá giờ ${over} phút, phụ phí ${fee}` : 'Check-out đúng giờ', staff });
    const pay = fee ? payments.create('SURCHARGE', 'booking', bookingId, fee, { method: 'CASH', createdBy: staff?.id }) : null;
    const pts = completeRewards(bookingId);
    notify.notifyUser(b.user_id, 'BOOKING', 'Cảm ơn bạn đã sử dụng HubPass',
      (pts ? `Bạn nhận được ${pts} điểm. ` : '') + 'Hãy đánh giá phòng để giúp chúng tôi cải thiện.', `/me/bookings/${b.code}`);
    return { fee, over, points: pts, surcharge_payment: pay };
  });
};

/** Cộng điểm theo số tiền dịch vụ phòng thực trả (không gồm F&B và phụ phí). */
function completeRewards(bookingId) {
  const b = db.q1('SELECT * FROM bookings WHERE id=?', [bookingId]);
  if (b.points_awarded || !b.user_id) return 0;
  const pts = loyalty.award(b.user_id, Math.max(0, b.total_amount - b.addons_amount), `booking:${b.code}`);
  db.x('UPDATE bookings SET points_awarded=? WHERE id=?', [pts, bookingId]);
  return pts;
}

exports.checkOutCombo = (id, staff = null) => {
  const c = db.q1('SELECT * FROM combo_orders WHERE id=?', [id]);
  if (!c || c.status !== 'IN_USE') throw new BusinessError('Combo không ở trạng thái đang sử dụng.');
  return db.tx(() => {
    db.x("UPDATE combo_orders SET status='COMPLETED', checkout_at=? WHERE id=?", [clock.nowDb(), id]);
    exports.revokeFor('combo', id, 'Đã check-out');
    log({ cid: id, action: 'CHECKOUT', reason: 'Check-out combo', staff });
    if (!c.user_id || c.points_awarded) return 0;
    const pts = loyalty.award(c.user_id, c.total_amount, `combo:${c.code}`);
    db.x('UPDATE combo_orders SET points_awarded=? WHERE id=?', [pts, id]);
    return pts;
  });
};

// ---------- IoT mô phỏng ----------
exports.deviceByKey = (key) => db.q1('SELECT * FROM iot_devices WHERE device_key=?', [String(key ?? '')]);

/** Thiết bị cửa gửi mã quét: hợp lệ thì tự check-in (nếu cần) và "mở cửa". */
exports.iotOpen = (device, raw) => {
  db.x('UPDATE iot_devices SET last_seen_at=? WHERE id=?', [clock.nowDb(), device.id]);
  const opened = () => db.x('UPDATE iot_devices SET last_open_at=? WHERE id=?', [clock.nowDb(), device.id]);
  const code = normalize(raw), ac = code ? db.q1('SELECT * FROM access_codes WHERE code=?', [code]) : null;
  if (ac?.booking_id) {
    const b = db.q1('SELECT * FROM bookings WHERE id=?', [ac.booking_id]), now = clock.nowDb();
    if (b?.status === 'IN_USE' && b.room_id === device.room_id && ac.status === 'ACTIVE'
        && bookingValidFrom(clock.fromDb(b.start_at), ac.valid_from) <= now && now <= ac.valid_until) {
      log({ ac, bid: b.id, action: 'DOOR_OPEN', reason: 'Mở cửa (đã check-in)', device });
      opened();
      return { ok: true, message: 'Cửa đã mở', booking: b.code };
    }
  }
  const res = exports.checkIn(raw, null, device);
  opened();
  log({ bid: res.kind === 'booking' ? res.id : null, action: 'DOOR_OPEN', reason: 'Mở cửa sau khi tự check-in', device });
  return { ok: true, message: 'Check-in thành công, cửa đã mở', booking: res.code };
};

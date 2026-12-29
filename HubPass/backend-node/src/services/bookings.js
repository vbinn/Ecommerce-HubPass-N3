'use strict';
/** Đặt phòng: giữ chỗ, thanh toán, hủy/hoàn tiền, gia hạn, đổi lịch, vắng mặt. */
const clock = require('../clock');
const db = require('../db');
const access = require('./access');
const audit = require('./audit');
const availability = require('./availability');
const combos = require('./combos');
const fnb = require('./fnb');
const jobs = require('./jobs');
const notify = require('./notify');
const payments = require('./payments');
const pricing = require('./pricing');
const seatMap = require('./seats');
const settings = require('./settings');
const shifts = require('./shifts');
const vouchers = require('./vouchers');
const { dumps } = require('../py');
const { BusinessError, VoucherError, genCode, roundK } = require('./common');

const byId = (id) => db.q1('SELECT * FROM bookings WHERE id=?', [id]);
const holdUntil = () => clock.toDb(clock.now().plus(settings.getInt('hold_minutes') * clock.MIN));
function newCode() {
  let c;
  do c = genCode('BK', 6); while (db.q1('SELECT 1 FROM bookings WHERE code=?', [c]));
  return c;
}
exports.getByCode = (code) => db.q1('SELECT * FROM bookings WHERE code=?', [(code || '').trim().toUpperCase()]);

/** Bậc hoàn tiền theo thời điểm hủy (cấu hình được). */
exports.refundPct = (start, facility = false) => {
  if (facility) return 100;
  const hours = (start - clock.now()) / clock.HOUR;
  if (hours >= settings.getInt('cancel_full_hours')) return 100;
  return hours >= settings.getInt('cancel_half_hours') ? settings.getInt('cancel_half_percent') : 0;
};
/** [phần trăm, số tiền phòng được hoàn] */
exports.refundPreview = (b, facility = false) => {
  const pct = exports.refundPct(clock.fromDb(b.start_at), facility);
  return [pct, roundK((Math.max(0, b.total_amount - b.addons_amount) * pct) / 100, settings.getInt('round_to'))];
};

// ---------- tạo đơn giữ chỗ ----------
exports.createHold = (room, start, end, { user = null, scope = 'ROOM', seats = 0, people = 1, voucherCode = null, addons = [], channel = 'ONLINE',
  staff = null, customerName = null, customerPhone = null, notes = null, payCash = false, seatCodes = [] } = {}) => {
  const rt = db.q1('SELECT * FROM room_types WHERE id=?', [room.type_id]);
  if (rt.booking_mode === 'SEAT') scope = scope === 'WHOLE' ? 'WHOLE' : 'SEATS';
  else { scope = 'ROOM'; seats = 0; }
  if (scope === 'SEATS') people = seats;
  else if (scope === 'WHOLE') { seats = room.capacity; people = Math.max(1, Math.min(people, room.capacity)); }
  if (people < 1 || people > room.capacity) throw new BusinessError(`Số người phải từ 1 đến ${room.capacity}.`);
  const walkIn = channel === 'WALK_IN', name = (user ? user.full_name : customerName || '').trim();
  if (!name) throw new BusinessError('Vui lòng nhập tên khách.');

  return db.tx(() => {
    jobs.expirePending();
    availability.validateWindow(start, end, { skipNotice: walkIn });
    if (user && !walkIn) {
      const pend = db.val("SELECT COUNT(*) FROM bookings WHERE user_id=? AND status='PENDING_PAYMENT' AND expires_at>?", [user.id, clock.nowDb()], 0);
      if (pend >= settings.getInt('max_pending_per_user')) throw new BusinessError(`Bạn đang có ${pend} đơn chờ thanh toán. Hãy thanh toán hoặc hủy bớt trước khi đặt thêm.`);
    }
    availability.checkAvailable(room, start, end, scope, seats);
    const picked = scope === 'SEATS' ? seatMap.assign(room, start, end, seats, seatCodes) : null;
    const { voucher, ...q } = pricing.quote(room, start, end, scope, seats, user, voucherCode);
    if (voucherCode && q.voucher_error) throw new VoucherError(q.voucher_error);
    const [lines, subtotal] = fnb.prepare(addons), exp = holdUntil();
    const id = db.insert('bookings', {
      code: newCode(), user_id: user?.id, customer_name: name, customer_phone: customerPhone || user?.phone, room_id: room.id, start_at: clock.toDb(start),
      end_at: clock.toDb(end), scope, seats, seat_codes: picked, people, status: 'PENDING_PAYMENT', payment_status: 'UNPAID', channel, created_by: staff?.id,
      base_amount: q.base_amount, discount_percent: q.discount_percent, discount_label: q.discount_label, promo_discount: q.promo_discount,
      voucher_id: voucher?.id, voucher_discount: q.voucher_discount, total_amount: q.room_total, expires_at: exp, notes, price_json: dumps(q), created_at: clock.nowDb(),
    });
    if (voucher) vouchers.reserve(voucher.id, user?.id, 'booking', id, q.voucher_discount);
    const addonsTotal = lines.length ? fnb.attachToBooking(id, user?.id, name, lines, subtotal, `${room.name} (tầng ${room.floor})`, exp) : 0;
    const total = q.room_total + addonsTotal;
    db.x('UPDATE bookings SET addons_amount=?, total_amount=? WHERE id=?', [addonsTotal, total, id]);
    const pid = payments.create('BOOKING', 'booking', id, total, { method: payCash ? 'CASH' : 'SEPAY', createdBy: staff?.id, expiresAt: exp });
    if (total === 0) {
      db.x("UPDATE payments SET status='PAID', paid_at=? WHERE id=?", [clock.nowDb(), pid]);
      exports.onBookingPaid(id);
    } else if (payCash) payments.payCash(payments.get(pid), staff, shifts.requireOpen(staff));
    audit.log('booking.create', 'booking', id, { after: { room: room.name, start: clock.toDb(start), total, channel, seats: picked || undefined }, actor: staff || user });
    return byId(id);
  });
};

exports.onBookingPaid = (id) => {
  const b = byId(id);
  if (b.status !== 'PENDING_PAYMENT') return;
  db.x("UPDATE bookings SET status='CONFIRMED', payment_status='PAID', paid_amount=?, confirmed_at=?, expires_at=NULL WHERE id=?", [b.total_amount, clock.nowDb(), id]);
  vouchers.commit('booking', id);
  for (const o of db.q("SELECT id FROM fnb_orders WHERE booking_id=? AND status='PENDING_PAYMENT' AND channel='ONLINE' "
    + "AND id NOT IN (SELECT ref_id FROM payments WHERE ref_type='fnb_order')", [id])) {
    db.x("UPDATE fnb_orders SET status='NEW', payment_status='PAID', expires_at=NULL WHERE id=?", [o.id]);
    notify.notifyRoles(['FNB_STAFF', 'RECEPTION'], 'FNB', 'Đơn đồ ăn/nước đặt kèm phòng', b.code, '/staff/fnb');
  }
  const code = access.issueForBooking(b), room = db.q1('SELECT name FROM rooms WHERE id=?', [b.room_id]);
  notify.notifyUser(b.user_id, 'BOOKING', 'Đặt phòng thành công',
    `Đơn ${b.code} · ${b.total_amount ? 'Đã thanh toán ' + clock.vnd(b.total_amount) : 'Miễn phí'}. ${room.name} · ${clock.fmtDt(b.start_at)} – ${clock.fmtTime(b.end_at)}.${b.seat_codes ? ` Ghế ${b.seat_codes.replaceAll(',', ', ')}.` : ''} Mã vào phòng: ${code}.`,
    `/me/bookings/${b.code}`, { email: true });
};

// ---------- hủy / hoàn tiền ----------
/** Trả về số tiền hoàn lại (đã tạo yêu cầu hoàn tiền). */
exports.cancel = (b0, actor, facility = false, reason = '') => db.tx(() => {
  const b = byId(b0.id), now = clock.nowDb(), status = facility ? 'CANCELLED_BY_FACILITY' : 'CANCELLED_BY_CUSTOMER';
  if (!['PENDING_PAYMENT', 'CONFIRMED'].includes(b.status)) throw new BusinessError('Đơn này không thể hủy (đã sử dụng, hết hạn hoặc đã hủy).');
  if (b.status === 'PENDING_PAYMENT') {
    let partial = 0;
    for (const p of db.q("SELECT * FROM payments WHERE ref_type='booking' AND ref_id=? AND status IN ('PENDING','UNDERPAID')", [b.id])) {
      partial += p.paid_amount;
      db.x("UPDATE payments SET status='CANCELLED' WHERE id=?", [p.id]);
    }
    if (partial) payments.createRefund('booking', b.id, partial, 'Hủy đơn khi đang thanh toán thiếu', { userId: b.user_id });
    db.x('UPDATE bookings SET status=?, cancelled_at=?, cancel_reason=?, payment_status=?, expires_at=NULL, pending_end_at=NULL WHERE id=?',
      [status, now, reason || 'Hủy khi chưa thanh toán', partial ? 'REFUND_DUE' : 'UNPAID', b.id]);
    vouchers.release('booking', b.id);
    cancelLinkedFnb(b.id);
    audit.log('booking.cancel', 'booking', b.id, { reason, actor });
    return partial;
  }
  const [pct, amt] = exports.refundPreview(b, facility), fnbRefund = cancelLinkedFnb(b.id);
  const total = amt + fnbRefund + exports.closePendingExtension(b);
  db.x('UPDATE bookings SET status=?, cancelled_at=?, cancel_reason=?, payment_status=?, pending_end_at=NULL WHERE id=?',
    [status, now, reason || (facility ? 'Cơ sở hủy' : 'Khách hủy'), total ? 'REFUND_DUE' : 'PAID', b.id]);
  access.revokeFor('booking', b.id, 'Đơn đã hủy');
  if (facility) vouchers.release('booking', b.id, true);
  if (amt) payments.createRefund('booking', b.id, amt, `Hủy đặt phòng (${pct}%)${facility ? ' – do cơ sở' : ''}`, { userId: b.user_id });
  if (fnbRefund) payments.createRefund('booking', b.id, fnbRefund, 'Hoàn đồ ăn/nước chưa phục vụ', { userId: b.user_id });
  if (facility && b.user_id) compensationVoucher(b);
  audit.log('booking.cancel', 'booking', b.id, { after: { refund: total, pct, facility }, reason, actor });
  notify.notifyUser(b.user_id, 'BOOKING', 'Đơn đặt phòng đã hủy', `Đơn ${b.code} đã hủy.${total ? ` Hoàn tiền dự kiến: ${clock.vnd(total)}.` : ''}`,
    `/me/bookings/${b.code}`, { email: true });
  return total;
});

/** Đóng khoản gia hạn chưa trả đủ khi đơn kết thúc/hủy, để khách không quét nhầm QR gia hạn cũ. Trả về tiền đã nhận dở dang. */
exports.closePendingExtension = (b) => {
  let partial = 0;
  for (const p of db.q("SELECT * FROM payments WHERE ref_type='booking' AND ref_id=? AND purpose='EXTEND' AND status IN ('PENDING','UNDERPAID')", [b.id])) {
    partial += p.paid_amount;
    db.x("UPDATE payments SET status='CANCELLED' WHERE id=?", [p.id]);
  }
  db.x('UPDATE bookings SET pending_end_at=NULL, pending_expires_at=NULL WHERE id=?', [b.id]);
  if (partial) payments.createRefund('booking', b.id, partial, 'Gia hạn thanh toán thiếu, đơn đã kết thúc hoặc hủy', { userId: b.user_id });
  return partial;
};

function cancelLinkedFnb(bookingId) {
  let refund = 0;
  for (const o of db.q("SELECT * FROM fnb_orders WHERE booking_id=? AND status IN ('PENDING_PAYMENT','NEW')", [bookingId])) {
    db.x("UPDATE fnb_orders SET status='CANCELLED', payment_status=CASE WHEN payment_status='PAID' THEN 'REFUND_DUE' ELSE payment_status END WHERE id=?", [o.id]);
    fnb.restoreStock(o.id);
    if (o.payment_status === 'PAID') refund += o.total;
  }
  return refund;
}

function compensationVoucher(b) {
  const value = settings.getInt('compensation_voucher_value');
  if (value <= 0) return;
  const now = clock.now(), code = genCode('DB', 6);
  db.insert('vouchers', {
    code, description: 'Voucher đền bù do cơ sở hủy đơn', type: 'FIXED', value, max_discount: 0, min_order: 0, starts_at: clock.toDb(now),
    ends_at: clock.toDb(now.plus(90 * clock.DAY)), usage_limit: 1, per_user_limit: 1, audience: 'ALL', applies_to: 'ALL', owner_user_id: b.user_id,
    is_public: 0, active: 1, created_at: clock.toDb(now),
  });
  notify.notifyUser(b.user_id, 'VOUCHER', 'Voucher đền bù', `Xin lỗi vì sự bất tiện. Mã ${code} giảm ${clock.vnd(value)} cho lần đặt sau.`, '/me/membership', { email: true });
}

// ---------- gia hạn ----------
/** Trả về khoản thanh toán của lần gia hạn. */
exports.extend = (b0, minutes, staff = null, payCash = false) => {
  const step = settings.getInt('slot_minutes');
  if (minutes < step || minutes % step) throw new BusinessError(`Thời gian gia hạn phải là bội số của ${step} phút.`);
  return db.tx(() => {
    const b = byId(b0.id);
    if (!['CONFIRMED', 'IN_USE'].includes(b.status) || b.payment_status !== 'PAID') throw new BusinessError('Chỉ gia hạn được đơn đã thanh toán và chưa kết thúc.');
    if (b.pending_end_at && b.pending_expires_at > clock.nowDb()) throw new BusinessError('Đang có yêu cầu gia hạn chờ thanh toán.');
    const oldEnd = clock.fromDb(b.end_at), newEnd = oldEnd.plus(minutes * clock.MIN), max = settings.getInt('max_hours');
    if (newEnd - clock.fromDb(b.start_at) > max * clock.HOUR) throw new BusinessError(`Tổng thời lượng không được vượt ${max} giờ.`);
    const w = availability.dayWindow(clock.localDateStr(b.start_at));
    if (!w || newEnd > w[1]) throw new BusinessError(`Không thể gia hạn quá giờ đóng cửa (${settings.get('close_time')}).`);
    const room = db.q1('SELECT * FROM rooms WHERE id=?', [b.room_id]);
    availability.checkAvailable(room, oldEnd, newEnd, b.scope, b.seats, b.id);
    if (b.scope === 'SEATS') seatMap.assign(room, oldEnd, newEnd, b.seats, seatMap.saved(room, b.seat_codes), { bookingId: b.id });   // phải ngồi tiếp đúng ghế cũ
    const rt = db.q1('SELECT * FROM room_types WHERE id=?', [room.type_id]), raw = pricing.rangePrice(rt, oldEnd, newEnd, b.scope, b.seats);
    const amount = raw - roundK((raw * b.discount_percent) / 100, settings.getInt('round_to')), exp = holdUntil();
    db.x('UPDATE bookings SET pending_end_at=?, pending_expires_at=? WHERE id=?', [clock.toDb(newEnd), exp, b.id]);
    const pid = payments.create('EXTEND', 'booking', b.id, amount,
      { method: payCash ? 'CASH' : 'SEPAY', meta: { new_end: clock.toDb(newEnd), minutes }, createdBy: staff?.id, expiresAt: exp });
    if (payCash) payments.payCash(payments.get(pid), staff, shifts.requireOpen(staff));
    audit.log('booking.extend', 'booking', b.id, { after: { minutes, amount }, actor: staff });
    return payments.get(pid);
  });
};

exports.onExtensionPaid = (id, payment, meta) => {
  const b = byId(id), newEnd = meta.new_end || b.pending_end_at;
  db.x('UPDATE bookings SET end_at=?, pending_end_at=NULL, pending_expires_at=NULL, total_amount=total_amount+?, paid_amount=paid_amount+?, reminded_end=0 WHERE id=?',
    [newEnd, payment.amount, payment.amount, id]);
  const ac = access.activeCode('booking', id);
  if (ac) db.x('UPDATE access_codes SET valid_until=? WHERE id=?', [clock.toDb(clock.fromDb(newEnd).plus(settings.getInt('code_after_end_minutes') * clock.MIN)), ac.id]);
  notify.notifyUser(b.user_id, 'BOOKING', 'Gia hạn thành công',
    `Đơn ${b.code} đã thanh toán ${clock.vnd(payment.amount)} tiền gia hạn. Giờ kết thúc mới: ${clock.fmtDt(newEnd)}.`, `/me/bookings/${b.code}`);
};

// ---------- đổi lịch ----------
/** Trả về phần chênh lệch được hoàn. */
exports.reschedule = (b0, newStart, actor = null) => db.tx(() => {
  const b = byId(b0.id);
  if (b.status !== 'CONFIRMED' || b.payment_status !== 'PAID') throw new BusinessError('Chỉ đổi lịch được đơn đã thanh toán và chưa sử dụng.');
  if (b.pending_end_at && b.pending_expires_at > clock.nowDb()) throw new BusinessError('Đang có yêu cầu gia hạn chờ thanh toán. Hãy thanh toán hoặc đợi hết hạn rồi đổi lịch.');
  if (b.reschedule_count >= settings.getInt('reschedule_free_count')) throw new BusinessError('Bạn đã dùng hết số lần đổi lịch miễn phí. Hãy hủy và đặt lại.');
  const minH = settings.getInt('reschedule_min_hours'), oldStart = clock.fromDb(b.start_at);
  if (oldStart - clock.now() < minH * clock.HOUR) throw new BusinessError(`Chỉ đổi lịch khi còn ít nhất ${minH} giờ trước giờ bắt đầu.`);
  const newEnd = newStart.plus(clock.fromDb(b.end_at) - oldStart);
  availability.validateWindow(newStart, newEnd);
  const room = db.q1('SELECT * FROM rooms WHERE id=?', [b.room_id]);
  availability.checkAvailable(room, newStart, newEnd, b.scope, b.seats, b.id);
  const picked = b.scope === 'SEATS' ? seatMap.keepOrAssign(room, newStart, newEnd, b.seats, b.seat_codes, { bookingId: b.id }) : null;
  const rt = db.q1('SELECT * FROM room_types WHERE id=?', [room.type_id]), base = pricing.rangePrice(rt, newStart, newEnd, b.scope, b.seats);
  const promo = roundK((base * b.discount_percent) / 100, settings.getInt('round_to'));
  const total = Math.max(0, base - promo - b.voucher_discount) + b.addons_amount, diff = b.total_amount - total;
  if (diff < 0) throw new BusinessError('Khung giờ mới có giá cao hơn. Hãy chọn khung giờ có giá bằng hoặc thấp hơn, hoặc hủy và đặt lại.');
  db.x('UPDATE bookings SET start_at=?, end_at=?, seat_codes=?, base_amount=?, promo_discount=?, total_amount=?, paid_amount=?, '
    + 'reschedule_count=reschedule_count+1, reminded_2h=0, reminded_15m=0, reminded_end=0 WHERE id=?',
  [clock.toDb(newStart), clock.toDb(newEnd), picked, base, promo, total, total, b.id]);
  const ac = access.activeCode('booking', b.id);
  if (ac) {
    db.x('UPDATE access_codes SET valid_from=?, valid_until=? WHERE id=?', [clock.toDb(newStart.minus(settings.getInt('checkin_early_minutes') * clock.MIN)),
      clock.toDb(newEnd.plus(settings.getInt('code_after_end_minutes') * clock.MIN)), ac.id]);
  }
  if (diff > 0) payments.createRefund('booking', b.id, diff, 'Chênh lệch giá khi đổi lịch', { userId: b.user_id });
  audit.log('booking.reschedule', 'booking', b.id, { before: { start: b.start_at }, after: { start: clock.toDb(newStart), refund: diff }, actor });
  notify.notifyUser(b.user_id, 'BOOKING', 'Đổi lịch thành công',
    `Đơn ${b.code} chuyển sang ${clock.fmtDt(newStart)}.${picked ? ` Ghế ${picked.replaceAll(',', ', ')}.` : ''}${diff ? ` Hoàn chênh lệch ${clock.vnd(diff)}.` : ''}`, `/me/bookings/${b.code}`);
  return diff;
});

// ---------- vắng mặt, phụ phí, khôi phục ----------
exports.markNoShow = (b0, staff = null, force = false) => {
  const b = byId(b0.id), grace = settings.getInt('noshow_grace_minutes');
  if (b.status !== 'CONFIRMED') throw new BusinessError('Chỉ đánh dấu vắng mặt cho đơn đã xác nhận và chưa check-in.');
  if (!force && clock.now() < clock.fromDb(b.start_at).plus(grace * clock.MIN)) throw new BusinessError(`Chỉ đánh dấu vắng mặt sau ${grace} phút kể từ giờ bắt đầu.`);
  db.tx(() => {
    db.x("UPDATE bookings SET status='NO_SHOW' WHERE id=?", [b.id]);
    exports.closePendingExtension(b);
    access.revokeFor('booking', b.id, 'Vắng mặt');
    audit.log('booking.no_show', 'booking', b.id, { actor: staff });
    notify.notifyUser(b.user_id, 'BOOKING', 'Đơn bị đánh dấu vắng mặt', `Bạn không check-in đơn ${b.code}. Theo chính sách, đơn không được hoàn tiền.`, `/me/bookings/${b.code}`);
    if (!b.user_id) return;
    const n = exports.noShowCount(b.user_id);
    if (n >= settings.getInt('noshow_warn_threshold')) {
      notify.notifyRoles(['ADMIN'], 'NOSHOW', 'Khách vắng mặt nhiều lần', `${b.customer_name} đã vắng mặt ${n} lần trong 30 ngày.`, `/admin/users/${b.user_id}`);
    }
  });
};
exports.noShowCount = (userId) => db.val("SELECT COUNT(*) FROM bookings WHERE user_id=? AND status='NO_SHOW' AND start_at>?",
  [userId, clock.toDb(clock.now().minus(30 * clock.DAY))], 0);
exports.onSurchargePaid = (id) => {
  const b = byId(id);
  db.x('UPDATE bookings SET surcharge_paid=1 WHERE id=?', [id]);
  notify.notifyUser(b.user_id, 'PAYMENT', 'Đã thanh toán phụ phí quá giờ',
    `Đơn ${b.code} đã thanh toán phụ phí ${clock.vnd(b.surcharge_amount)}.`, `/me/bookings/${b.code}`);
};

/** Khôi phục đơn đã hết hạn khi tiền đến muộn (chỉ khi phòng còn trống). */
exports.restoreForPayment = (p) => {
  if (p.ref_type === 'combo_order') return combos.restoreForPayment(p);
  if (p.ref_type !== 'booking' || p.purpose !== 'BOOKING') throw new BusinessError('Loại thanh toán này không thể khôi phục, hãy hoàn tiền.');
  const b = byId(p.ref_id);
  if (b.status !== 'EXPIRED') throw new BusinessError('Đơn không ở trạng thái hết hạn.');
  const room = db.q1('SELECT * FROM rooms WHERE id=?', [b.room_id]), start = clock.fromDb(b.start_at), end = clock.fromDb(b.end_at);
  availability.checkAvailable(room, start, end, b.scope, b.seats, b.id);
  if (end <= clock.now()) throw new BusinessError('Khung giờ của đơn đã trôi qua, hãy hoàn tiền.');
  const picked = b.scope === 'SEATS' ? seatMap.keepOrAssign(room, start, end, b.seats, b.seat_codes, { bookingId: b.id }) : null;
  db.x("UPDATE bookings SET status='PENDING_PAYMENT', expires_at=?, seat_codes=? WHERE id=?", [holdUntil(), picked, b.id]);
  vouchers.reclaim('booking', b.id);
};

// ---------- tiện ích hiển thị ----------
exports.detail = (b) => ({
  room: db.q1('SELECT r.*, t.name AS type_name FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.id=?', [b.room_id]),
  payments: db.q("SELECT * FROM payments WHERE ref_type='booking' AND ref_id=? ORDER BY id", [b.id]),
  code: access.activeCode('booking', b.id),
  fnb: db.q('SELECT * FROM fnb_orders WHERE booking_id=? ORDER BY id', [b.id]).map((o) => [o, fnb.itemsOf(o.id)]),
  refunds: db.q("SELECT * FROM refunds WHERE ref_type='booking' AND ref_id=? ORDER BY id", [b.id]),
  review: db.q1('SELECT * FROM reviews WHERE booking_id=?', [b.id]),
  logs: db.q('SELECT * FROM checkin_logs WHERE booking_id=? ORDER BY id DESC LIMIT 20', [b.id]),
});

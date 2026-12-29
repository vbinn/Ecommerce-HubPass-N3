'use strict';
/** Combo (đồ uống + chỗ ngồi khu học chung trong ngày), dùng chung sổ sức chứa với phòng 100 chỗ. */
const clock = require('../clock');
const db = require('../db');
const access = require('./access');
const audit = require('./audit');
const availability = require('./availability');
const bookings = require('./bookings');
const jobs = require('./jobs');
const notify = require('./notify');
const payments = require('./payments');
const seatMap = require('./seats');
const settings = require('./settings');
const shifts = require('./shifts');
const vouchers = require('./vouchers');
const { BusinessError, ConflictError, genCode, roundK } = require('./common');

const byId = (id) => db.q1('SELECT * FROM combo_orders WHERE id=?', [id]);
const holdUntil = () => clock.toDb(clock.now().plus(settings.getInt('hold_minutes') * clock.MIN));
exports.activeCombos = () => db.q('SELECT * FROM combos WHERE active=1 ORDER BY price');

/** Combo dùng chung 100 chỗ với đặt theo giờ, không có hạn mức riêng. */
exports.dayStatus = (day) => {
  const sold = availability.combosSold(day), hall = access.hallRoom(), w = availability.dayWindow(day);
  const whole = !!(hall && w && availability.wholeHallExists(hall.id, w[0], w[1]));
  // combo giữ ghế cả ngày nên chỉ tính ghế trống suốt từ bây giờ (hoặc giờ mở cửa) tới lúc đóng cửa
  const left = hall && w && !whole && clock.now() < w[1] ? seatMap.freeCount(hall, ...seatMap.comboWindow(day)) : 0;
  return { capacity: hall?.capacity ?? 0, sold, left, whole, closed: !w };
};

function newCode() {
  let c;
  do c = genCode('CB', 6); while (db.q1('SELECT 1 FROM combo_orders WHERE code=?', [c]));
  return c;
}

/** Trả về [đơn combo, khoản thanh toán]. */
exports.createOrder = (comboId, day, { user = null, voucherCode = null, channel = 'ONLINE', createdBy = null, customerName = null, customerPhone = null, cashStaff = null, seatCodes = [] } = {}) => {
  const combo = db.q1('SELECT * FROM combos WHERE id=? AND active=1', [comboId]);
  if (!combo) throw new BusinessError('Combo không tồn tại hoặc đã ngừng bán.');
  const today = clock.localToday(), adv = settings.getInt('advance_days');
  if (day < today) throw new BusinessError('Không thể mua combo cho ngày đã qua.');
  if ((clock.parseDay(day) - clock.parseDay(today)) / clock.DAY > adv) throw new BusinessError(`Chỉ bán combo trước tối đa ${adv} ngày.`);
  return db.tx(() => {
    jobs.expirePending();
    const w = availability.dayWindow(day);
    if (!w) throw new BusinessError(`Ngày ${day} cơ sở đóng cửa.`);
    if (day === today && clock.now() > w[1].minus(clock.HOUR)) throw new BusinessError('Đã quá muộn để mua combo trong hôm nay.');
    if (day === today && combo.hours && clock.now().plus(combo.hours * clock.HOUR) > w[1]) throw new BusinessError(`Hôm nay không còn đủ ${combo.hours} giờ trước khi đóng cửa. Hãy chọn combo ngắn hơn hoặc ngày khác.`);
    const st = exports.dayStatus(day);
    if (st.whole) throw new ConflictError('Ngày này phòng lớn đã được thuê nguyên phòng, không bán combo.');
    if (st.left <= 0) throw new ConflictError('Khu học chung ngày này không còn ghế trống cả ngày.');
    if (user && db.val("SELECT COUNT(*) FROM combo_orders WHERE user_id=? AND status='PENDING_PAYMENT' AND expires_at>?", [user.id, clock.nowDb()], 0)
      >= settings.getInt('max_pending_per_user')) throw new BusinessError('Bạn đang có quá nhiều đơn combo chờ thanh toán.');
    const hall = access.hallRoom(), seat = hall ? seatMap.assign(hall, ...seatMap.comboWindow(day), 1, seatCodes) : null;
    const base = combo.price, [v, vdisc] = voucherCode ? vouchers.validate(voucherCode, user, 'COMBO', base) : [null, 0];
    const total = Math.max(0, base - vdisc), exp = holdUntil();
    const id = db.insert('combo_orders', {
      code: newCode(), user_id: user?.id, customer_name: customerName || user?.full_name || 'Khách', customer_phone: customerPhone || user?.phone, combo_id: comboId, hours: combo.hours, drink_qty: combo.drink_qty, seat_codes: seat,
      use_date: day, status: 'PENDING_PAYMENT', payment_status: 'UNPAID', channel, created_by: createdBy, base_amount: base, voucher_id: v?.id,
      voucher_discount: vdisc, total_amount: total, expires_at: exp, created_at: clock.nowDb(),
    });
    if (v) vouchers.reserve(v.id, user?.id, 'combo_order', id, vdisc);
    const pid = payments.create('COMBO', 'combo_order', id, total, { method: cashStaff ? 'CASH' : 'SEPAY', createdBy, expiresAt: exp });
    if (total === 0) {
      db.x("UPDATE payments SET status='PAID', paid_at=? WHERE id=?", [clock.nowDb(), pid]);
      exports.onPaid(id);
    } else if (cashStaff) payments.payCash(payments.get(pid), cashStaff, shifts.requireOpen(cashStaff));
    audit.log('combo.create', 'combo_order', id, { after: { day, total, channel }, actor: cashStaff || user });
    return [byId(id), payments.get(pid)];
  });
};

exports.onPaid = (id) => {
  const c = byId(id);
  if (c.status !== 'PENDING_PAYMENT') return;
  db.x("UPDATE combo_orders SET status='CONFIRMED', payment_status='PAID', paid_amount=?, confirmed_at=?, expires_at=NULL WHERE id=?", [c.total_amount, clock.nowDb(), id]);
  vouchers.commit('combo_order', id);
  access.issueForCombo(c);
  notify.notifyUser(c.user_id, 'COMBO', 'Mua combo thành công',
    `Combo ${c.code} · ${c.total_amount ? 'Đã thanh toán ' + clock.vnd(c.total_amount) : 'Miễn phí'}. Sử dụng ngày ${clock.fmtDayStr(c.use_date)}.${c.seat_codes ? ` Ghế ${c.seat_codes}.` : ''} Xem mã QR trong chi tiết đơn.`,
    `/me/combos/${c.code}`, { email: true });
};

exports.cancel = (c, actor, facility = false, reason = '') => {
  if (!['PENDING_PAYMENT', 'CONFIRMED'].includes(c.status)) throw new BusinessError('Combo này không thể hủy.');
  const status = facility ? 'CANCELLED_BY_FACILITY' : 'CANCELLED_BY_CUSTOMER';
  return db.tx(() => {
    if (c.status === 'PENDING_PAYMENT') {
      db.x('UPDATE combo_orders SET status=?, cancelled_at=?, cancel_reason=? WHERE id=?', [status, clock.nowDb(), reason || 'Hủy khi chưa thanh toán', c.id]);
      db.x("UPDATE payments SET status='CANCELLED' WHERE ref_type='combo_order' AND ref_id=? AND status='PENDING'", [c.id]);
      vouchers.release('combo_order', c.id);
      return 0;
    }
    const pct = bookings.refundPct(clock.parseLocal(c.use_date, settings.get('open_time')), facility), amt = roundK((c.total_amount * pct) / 100);
    db.x('UPDATE combo_orders SET status=?, cancelled_at=?, cancel_reason=?, payment_status=? WHERE id=?',
      [status, clock.nowDb(), reason || 'Khách hủy', amt ? 'REFUND_DUE' : 'PAID', c.id]);
    access.revokeFor('combo', c.id, 'Đơn đã hủy');
    if (facility) vouchers.release('combo_order', c.id, true);
    if (amt) payments.createRefund('combo_order', c.id, amt, `Hủy combo (${pct}%)`, { userId: c.user_id });
    audit.log('combo.cancel', 'combo_order', c.id, { after: { refund: amt, pct }, reason, actor });
    return amt;
  });
};

exports.claimDrink = (id, staff) => {
  const c = byId(id);
  if (!c || !['IN_USE', 'CONFIRMED'].includes(c.status)) throw new BusinessError('Combo chưa check-in hoặc đã kết thúc.');
  if (c.drinks_claimed >= c.drink_qty) throw new BusinessError('Đồ uống của combo này đã được nhận đủ.');
  db.x('UPDATE combo_orders SET drinks_claimed=drinks_claimed+1, drink_claimed_at=? WHERE id=?', [clock.nowDb(), id]);
  audit.log('combo.claim_drink', 'combo_order', id, { after: { drinks: `${c.drinks_claimed + 1}/${c.drink_qty}` }, actor: staff });
};

/** Thêm giờ hết combo (ends_at) và cờ quá giờ cho đơn đang ngồi; combo cả ngày thì không có. */
exports.withEnd = (o) => {
  if (!o.hours || o.status !== 'IN_USE') return { ...o, ends_at: null, over: false };
  const end = clock.fromDb(o.checkin_at).plus(o.hours * clock.HOUR), close = clock.parseLocal(o.use_date, settings.get('close_time')), at = end > close ? close : end;
  return { ...o, ends_at: clock.toDb(at), over: clock.now() > at };
};

exports.restoreForPayment = (p) => {
  const c = byId(p.ref_id);
  if (c.status !== 'EXPIRED') throw new BusinessError('Đơn combo không ở trạng thái hết hạn.');
  if (exports.dayStatus(c.use_date).left <= 0) throw new ConflictError('Combo ngày này đã hết chỗ, không thể khôi phục. Hãy hoàn tiền.');
  const hall = access.hallRoom(), seat = hall ? seatMap.keepOrAssign(hall, ...seatMap.comboWindow(c.use_date), 1, c.seat_codes, { comboId: c.id }) : null;
  db.x("UPDATE combo_orders SET status='PENDING_PAYMENT', expires_at=?, seat_codes=? WHERE id=?", [holdUntil(), seat, c.id]);
  vouchers.reclaim('combo_order', c.id);
};

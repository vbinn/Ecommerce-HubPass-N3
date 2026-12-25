'use strict';
/** Tác vụ nền: nhả chỗ hết hạn, đánh dấu vắng mặt, nhắc lịch. */
const clock = require('../clock');
const db = require('../db');
const access = require('./access');
const bookings = require('./bookings');
const fnb = require('./fnb');
const notify = require('./notify');
const payments = require('./payments');
const vouchers = require('./vouchers');

function expirePayments(refType, refId, purpose = null) {
  let partial = 0;
  for (const p of db.q(`SELECT * FROM payments WHERE ref_type=? AND ref_id=? AND status IN ('PENDING','UNDERPAID')${purpose ? ' AND purpose=?' : ''}`,
    purpose ? [refType, refId, purpose] : [refType, refId])) {
    partial += p.paid_amount;
    db.x("UPDATE payments SET status='EXPIRED' WHERE id=?", [p.id]);
  }
  return partial;
}

/** Chuyển các đơn giữ chỗ quá hạn sang EXPIRED và nhả phòng/voucher/kho. */
exports.expirePending = () => db.tx(() => {
  const now = clock.nowDb();
  let n = 0;
  const refund = (type, row, partial, reason) => partial && payments.createRefund(type, row.id, partial, reason, { userId: row.user_id });
  for (const b of db.q("SELECT * FROM bookings WHERE status='PENDING_PAYMENT' AND expires_at<=?", [now])) {
    const partial = expirePayments('booking', b.id, 'BOOKING');
    db.x("UPDATE bookings SET status='EXPIRED', payment_status=? WHERE id=?", [partial ? 'REFUND_DUE' : 'UNPAID', b.id]);
    refund('booking', b, partial, 'Thanh toán thiếu, đơn hết hạn giữ chỗ');
    vouchers.release('booking', b.id);
    for (const o of db.q("SELECT id FROM fnb_orders WHERE booking_id=? AND status='PENDING_PAYMENT'", [b.id])) {
      db.x("UPDATE fnb_orders SET status='EXPIRED' WHERE id=?", [o.id]);
      fnb.restoreStock(o.id);
    }
    notify.notifyUser(b.user_id, 'BOOKING', 'Đơn giữ chỗ đã hết hạn', `Đơn ${b.code} chưa được thanh toán nên đã tự hủy.`);
    n++;
  }
  for (const b of db.q('SELECT * FROM bookings WHERE pending_end_at IS NOT NULL AND pending_expires_at<=?', [now])) {
    const partial = expirePayments('booking', b.id, 'EXTEND');
    db.x('UPDATE bookings SET pending_end_at=NULL, pending_expires_at=NULL WHERE id=?', [b.id]);
    refund('booking', b, partial, 'Gia hạn thanh toán thiếu, hết hạn');
    n++;
  }
  for (const c of db.q("SELECT * FROM combo_orders WHERE status='PENDING_PAYMENT' AND expires_at<=?", [now])) {
    const partial = expirePayments('combo_order', c.id);
    db.x("UPDATE combo_orders SET status='EXPIRED', payment_status=? WHERE id=?", [partial ? 'REFUND_DUE' : 'UNPAID', c.id]);
    refund('combo_order', c, partial, 'Thanh toán thiếu, combo hết hạn giữ chỗ');
    vouchers.release('combo_order', c.id);
    n++;
  }
  for (const o of db.q("SELECT * FROM fnb_orders WHERE status='PENDING_PAYMENT' AND expires_at<=? AND id IN (SELECT ref_id FROM payments WHERE ref_type='fnb_order')", [now])) {
    const partial = expirePayments('fnb_order', o.id);
    db.x("UPDATE fnb_orders SET status='EXPIRED' WHERE id=?", [o.id]);
    fnb.restoreStock(o.id);
    refund('fnb_order', o, partial, 'Thanh toán thiếu, đơn F&B hết hạn');
    n++;
  }
  return n;
});

/** Đơn CONFIRMED đã qua giờ kết thúc mà không check-in → NO_SHOW. Combo qua ngày → NO_SHOW. */
exports.autoNoShow = () => {
  let n = 0;
  for (const b of db.q("SELECT * FROM bookings WHERE status='CONFIRMED' AND end_at<=?", [clock.nowDb()])) { bookings.markNoShow(b, null, true); n++; }
  for (const c of db.q("SELECT * FROM combo_orders WHERE status='CONFIRMED' AND use_date<?", [clock.localToday()])) {
    db.x("UPDATE combo_orders SET status='NO_SHOW' WHERE id=?", [c.id]);
    access.revokeFor('combo', c.id, 'Hết ngày sử dụng');
    n++;
  }
  return n;
};

exports.sendReminders = () => {
  const now = clock.now();
  let n = 0;
  const remind = (status, col, flag, minutes, title, body, email = false) => {
    for (const b of db.q(`SELECT * FROM bookings WHERE status=? AND ${col}>? AND ${col}<=? AND ${flag}=0`, [status, clock.toDb(now), clock.toDb(now.plus(minutes * clock.MIN))])) {
      db.x(`UPDATE bookings SET ${flag}=1 WHERE id=?`, [b.id]);
      notify.notifyUser(b.user_id, 'REMINDER', title, body(b), `/me/bookings/${b.code}`, { email });
      n++;
    }
  };
  remind('CONFIRMED', 'start_at', 'reminded_2h', 120, 'Sắp đến giờ đặt phòng', (b) => `Đơn ${b.code} bắt đầu lúc ${clock.fmtTime(b.start_at)}. Mã vào phòng có trong trang đơn.`, true);
  remind('CONFIRMED', 'start_at', 'reminded_15m', 15, '15 phút nữa đến giờ', (b) => `Đơn ${b.code} sắp bắt đầu.`);
  remind('IN_USE', 'end_at', 'reminded_end', 10, 'Còn 10 phút là hết giờ', (b) => `Đơn ${b.code} sắp kết thúc. Bạn có thể gia hạn nếu cần.`);
  return n;
};

exports.runAll = () => ({ expired: exports.expirePending(), no_show: exports.autoNoShow(), reminders: exports.sendReminders() });

/** Chạy mỗi 30 giây; trả về hàm dừng. */
exports.startBackground = (seconds = 30) => {
  const t = setInterval(() => { try { exports.runAll(); } catch (e) { console.error(`[JOBS ERROR] ${e.message}`); } }, seconds * 1000);
  t.unref();
  return () => clearInterval(t);
};

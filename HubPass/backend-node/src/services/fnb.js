'use strict';
/** Đồ ăn & nước: menu, kho, đơn đặt trước cùng booking, đơn bán tại quầy, đơn giao tới phòng. */
const clock = require('../clock');
const db = require('../db');
const audit = require('./audit');
const notify = require('./notify');
const payments = require('./payments');
const settings = require('./settings');
const shifts = require('./shifts');
const { BusinessError, genCode } = require('./common');

const byId = (id) => db.q1('SELECT * FROM fnb_orders WHERE id=?', [id]);
const holdUntil = () => clock.toDb(clock.now().plus(settings.getInt('hold_minutes') * clock.MIN));
exports.menu = () => db.q("SELECT * FROM fnb_items WHERE status!='HIDDEN' ORDER BY category, name");
exports.itemsOf = (id) => db.q('SELECT * FROM fnb_order_items WHERE order_id=?', [id]);
exports.queue = () => db.q("SELECT * FROM fnb_orders WHERE status IN ('NEW','PREPARING') ORDER BY created_at").map((o) => [o, exports.itemsOf(o.id)]);

/** raw: [[mã món, số lượng], ...] → [[{item, qty}], tạm tính]. Kiểm tra món còn hàng. */
exports.prepare = (raw) => {
  const lines = [];
  let subtotal = 0;
  for (const [id, qty] of raw) {
    if (qty <= 0) continue;
    if (qty > 20) throw new BusinessError('Mỗi món tối đa 20 phần mỗi đơn.');
    const item = db.q1('SELECT * FROM fnb_items WHERE id=?', [id]);
    if (!item || item.status === 'HIDDEN') throw new BusinessError('Có món không còn trong thực đơn.');
    if (item.status === 'SOLD_OUT' || (item.stock !== null && item.stock < qty)) throw new BusinessError(`Món "${item.name}" đã hết hoặc không đủ số lượng.`);
    lines.push({ item, qty });
    subtotal += item.price * qty;
  }
  return [lines, subtotal];
};

exports.restoreStock = (orderId) => {
  for (const r of exports.itemsOf(orderId)) {
    db.x("UPDATE fnb_items SET stock=stock+?, status=CASE WHEN status='SOLD_OUT' THEN 'AVAILABLE' ELSE status END WHERE id=? AND stock IS NOT NULL", [r.qty, r.item_id]);
  }
};

function insertOrder(lines, subtotal, fee, vals) {
  let code;
  do code = genCode('FB', 6); while (db.q1('SELECT 1 FROM fnb_orders WHERE code=?', [code]));
  const id = db.insert('fnb_orders', { code, subtotal, delivery_fee: fee, total: subtotal + fee, status: 'PENDING_PAYMENT', created_at: clock.nowDb(), ...vals });
  for (const { item, qty } of lines) {
    db.insert('fnb_order_items', { order_id: id, item_id: item.id, name: item.name, price: item.price, qty });
    if (item.stock === null) continue;
    db.x('UPDATE fnb_items SET stock=stock-? WHERE id=?', [qty, item.id]);
    db.x("UPDATE fnb_items SET status='SOLD_OUT' WHERE id=? AND stock<=0", [item.id]);
  }
  return id;
}

/** Đặt trước cùng booking (thanh toán chung với booking). Trả về số tiền F&B gồm phí phục vụ. */
exports.attachToBooking = (bookingId, userId, customerName, lines, subtotal, location, expiresAt) => {
  const fee = settings.getInt('delivery_fee');
  insertOrder(lines, subtotal, fee, { booking_id: bookingId, user_id: userId, customer_name: customerName, channel: 'ONLINE', location_text: location, expires_at: expiresAt });
  return subtotal + fee;
};

/** Khách đang dùng phòng gọi thêm đồ (trả trước). Trả về id khoản thanh toán. */
exports.orderForActiveBooking = (user, booking, raw) => {
  if (booking.status !== 'IN_USE') throw new BusinessError('Chỉ gọi đồ khi bạn đang sử dụng phòng (đã check-in).');
  return db.tx(() => {
    const [lines, subtotal] = exports.prepare(raw);
    if (!lines.length) throw new BusinessError('Vui lòng chọn ít nhất một món.');
    const room = db.q1('SELECT * FROM rooms WHERE id=?', [booking.room_id]), exp = holdUntil(), fee = settings.getInt('delivery_fee');
    const id = insertOrder(lines, subtotal, fee, { booking_id: booking.id, user_id: user.id, customer_name: booking.customer_name, channel: 'ONLINE',
      location_text: `${room.name} (tầng ${room.floor})`, expires_at: exp });
    return payments.create('FNB', 'fnb_order', id, subtotal + fee, { expiresAt: exp });
  });
};

/** Bán tại quầy: CASH → thu ngay (cần mở ca); QR → tạo mã thanh toán chờ quét. Trả về id khoản thanh toán. */
exports.posSale = (staff, raw, method, location = null, customerName = null) => db.tx(() => {
  const [lines, subtotal] = exports.prepare(raw);
  if (!lines.length) throw new BusinessError('Vui lòng chọn ít nhất một món.');
  const cash = method === 'CASH', shift = cash ? shifts.requireOpen(staff) : shifts.current(staff.id), exp = holdUntil();
  const id = insertOrder(lines, subtotal, 0, { customer_name: customerName || 'Khách tại quầy', channel: 'COUNTER', location_text: location,
    created_by: staff.id, shift_id: shift?.id, expires_at: exp });
  const pid = payments.create('FNB', 'fnb_order', id, subtotal, { method: cash ? 'CASH' : 'SEPAY', createdBy: staff.id, shiftId: shift?.id, expiresAt: exp });
  if (cash) payments.payCash(payments.get(pid), staff, shift);
  audit.log('fnb.pos_sale', 'fnb_order', id, { after: { total: subtotal, method }, actor: staff });
  return pid;
});

exports.onPaid = (id) => {
  db.x("UPDATE fnb_orders SET status='NEW', payment_status='PAID', expires_at=NULL WHERE id=? AND status='PENDING_PAYMENT'", [id]);
  const o = byId(id);
  notify.notifyUser(o.user_id, 'FNB', 'Đơn đồ ăn/nước đã được xác nhận',
    `Đơn ${o.code} đã thanh toán ${clock.vnd(o.total)}. Nhân viên sẽ phục vụ bạn sớm.`, '/me/bookings');
  notify.notifyRoles(['FNB_STAFF', 'RECEPTION'], 'FNB', `Đơn F&B mới ${o.code}`, o.location_text || 'Tại quầy', '/staff/fnb');
};

const NEXT = { NEW: 'PREPARING', PREPARING: 'SERVED' };
exports.advance = (id, staff) => {
  const o = byId(id), next = NEXT[o?.status];
  if (!next) throw new BusinessError('Đơn không thể chuyển trạng thái.');
  db.x("UPDATE fnb_orders SET status=?, served_at=CASE WHEN ?='SERVED' THEN ? ELSE served_at END WHERE id=?", [next, next, clock.nowDb(), id]);
  audit.log('fnb.status', 'fnb_order', id, { before: { status: o.status }, after: { status: next }, actor: staff });
  if (next === 'SERVED') notify.notifyUser(o.user_id, 'FNB', 'Đơn đồ ăn/nước đã được phục vụ', `Mã ${o.code}.`);
};

/** Chỉ hủy khi còn ở trạng thái NEW (chưa chế biến). Đã thanh toán → tạo yêu cầu hoàn tiền. */
exports.cancel = (id, actor, reason) => {
  const o = byId(id);
  if (!['NEW', 'PENDING_PAYMENT'].includes(o?.status)) throw new BusinessError('Chỉ hủy được đơn chưa chế biến.');
  db.tx(() => {
    db.x("UPDATE fnb_orders SET status='CANCELLED' WHERE id=?", [id]);
    exports.restoreStock(id);
    db.x("UPDATE payments SET status='CANCELLED' WHERE ref_type='fnb_order' AND ref_id=? AND status IN ('PENDING','UNDERPAID')", [id]);
    if (o.payment_status === 'PAID') {
      const cash = db.q1("SELECT 1 FROM payments WHERE ref_type='fnb_order' AND ref_id=? AND status='PAID' AND method='CASH'", [id]);
      if (!cash) payments.createRefund('fnb_order', id, o.total, `Hủy đơn F&B: ${reason}`, { userId: o.user_id });
      db.x('UPDATE fnb_orders SET payment_status=? WHERE id=?', [cash ? 'REFUNDED' : 'REFUND_DUE', id]);
    }
    audit.log('fnb.cancel', 'fnb_order', id, { reason, actor });
  });
};

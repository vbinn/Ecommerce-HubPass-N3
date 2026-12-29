'use strict';
/** Thanh toán: tạo giao dịch, QR SePay, webhook (xác minh, chống trùng), đối soát, hoàn tiền. */
const crypto = require('node:crypto');
const { SePayPgClient } = require('sepay-pg-node');
const clock = require('../clock');
const config = require('../config');
const db = require('../db');
const audit = require('./audit');
const bookings = require('./bookings');
const combos = require('./combos');
const fnb = require('./fnb');
const notify = require('./notify');
const { dumps, loads } = require('../py');
const { BusinessError, genCode, REF_TABLE } = require('./common');

// ---------- tạo / tra cứu ----------
function newCode() {
  let c;
  do c = genCode(config.SEPAY_CODE_PREFIX, 8); while (db.q1('SELECT 1 FROM payments WHERE code=?', [c]));
  return c;
}
exports.create = (purpose, refType, refId, amount, { method = 'SEPAY', meta = null, createdBy = null, shiftId = null, expiresAt = null } = {}) => db.insert('payments', {
  code: newCode(), purpose, ref_type: refType, ref_id: refId, amount, method, status: 'PENDING', meta: meta ? dumps(meta) : null,
  created_by: createdBy, shift_id: shiftId, created_at: clock.nowDb(), expires_at: expiresAt,
});
exports.get = (id) => db.q1('SELECT * FROM payments WHERE id=?', [id]);
exports.getByCode = (code) => db.q1('SELECT * FROM payments WHERE code=?', [String(code ?? '').trim().toUpperCase()]);
exports.activeFor = (refType, refId, purpose = null) => db.q1(
  `SELECT * FROM payments WHERE ref_type=? AND ref_id=? AND status IN ('PENDING','UNDERPAID')${purpose ? ' AND purpose=?' : ''} ORDER BY id DESC LIMIT 1`,
  purpose ? [refType, refId, purpose] : [refType, refId]);

const reference = p => db.q1(`SELECT * FROM ${REF_TABLE[p.ref_type]} WHERE id=?`, [p.ref_id]);
exports.qrInfo = (p, ref = reference(p)) => {
  const remaining = Math.max(0, p.amount - p.paid_amount);
  const bank = config.SEPAY_BANK.trim(), account = config.SEPAY_VA || config.SEPAY_ACCOUNT;
  const configured = !!(bank && config.SEPAY_ACCOUNT && config.SEPAY_API_KEY.trim() && config.SEPAY_CODE_PREFIX.trim());
  const available = configured && payable(p, ref);
  return {
    code: p.code, amount: p.amount, remaining, bank, account, configured,
    url: available ? 'https://qr.sepay.vn/img?' + new URLSearchParams({ bank, acc: account, amount: remaining, des: p.code, template: 'compact' }) : null,
  };
};

// ---------- cập nhật đối tượng được thanh toán ----------
const ownerOf = (p) => db.q1(`SELECT user_id FROM ${REF_TABLE[p.ref_type]} WHERE id=?`, [p.ref_id])?.user_id ?? null;

/** Gọi khi một khoản thanh toán đủ tiền (đúng hoặc thừa). */
function onPaid(p) {
  if (p.purpose === 'BOOKING') bookings.onBookingPaid(p.ref_id);
  else if (p.purpose === 'EXTEND') bookings.onExtensionPaid(p.ref_id, p, loads(p.meta, {}));
  else if (p.purpose === 'SURCHARGE') bookings.onSurchargePaid(p.ref_id);
  else if (p.purpose === 'COMBO') combos.onPaid(p.ref_id);
  else if (p.purpose === 'FNB') fnb.onPaid(p.ref_id);
}

/** Ghi nhận tiền vào một khoản thanh toán. Trả về: PAID | UNDERPAID | LATE | DUP. */
exports.addFunds = (p, amount, method = null) => {
  if (['EXPIRED', 'CANCELLED'].includes(p.status)) return 'LATE';
  if (p.status === 'PAID') return 'DUP';
  const paid = p.paid_amount + amount;
  if (paid >= p.amount) {
    db.x("UPDATE payments SET paid_amount=?, status='PAID', paid_at=?, method=COALESCE(?,method) WHERE id=?", [paid, clock.nowDb(), method, p.id]);
    if (paid > p.amount) exports.createRefund(p.ref_type, p.ref_id, paid - p.amount, 'Khách chuyển thừa tiền', { paymentId: p.id, userId: ownerOf(p) });
    onPaid(exports.get(p.id));
    return 'PAID';
  }
  db.x("UPDATE payments SET paid_amount=?, status='UNDERPAID' WHERE id=?", [paid, p.id]);
  // thiếu tiền gia hạn/phụ phí không làm đơn gốc thành "chưa trả đủ"
  if (['BOOKING', 'COMBO'].includes(p.purpose)) db.x(`UPDATE ${REF_TABLE[p.ref_type]} SET payment_status='UNDERPAID' WHERE id=?`, [p.ref_id]);
  notify.notifyUser(ownerOf(p), 'PAYMENT', 'Thanh toán còn thiếu',
    `Bạn đã chuyển ${clock.vnd(paid)}, còn thiếu ${clock.vnd(p.amount - paid)}. Vui lòng chuyển bù trước khi hết hạn giữ chỗ.`, `/pay/${p.code}`);
  return 'UNDERPAID';
};

/** Nhân viên thu tiền mặt đủ số tiền của khoản thanh toán. */
exports.payCash = (p, staff, shift) => {
  if (!exports.isOpen(p, reference(p))) throw new BusinessError('Khoản thanh toán này không còn ở trạng thái chờ thu.');
  db.x("UPDATE payments SET method='CASH', shift_id=?, created_by=COALESCE(created_by,?) WHERE id=?", [shift.id, staff.id, p.id]);
  p = exports.get(p.id);
  const remaining = p.amount - p.paid_amount;
  audit.log('payment.cash', 'payment', p.id, { after: { amount: remaining, code: p.code }, actor: staff });
  return exports.addFunds(p, remaining, 'CASH');
};

exports.isOpen = (p, ref) => {
  if (!ref || !['PENDING', 'UNDERPAID'].includes(p.status) || !Number.isSafeInteger(p.amount - p.paid_amount)
    || p.amount <= p.paid_amount || p.paid_amount < 0) return false;
  const now = clock.nowDb();
  if (p.expires_at && p.expires_at <= now) return false;
  if (p.purpose === 'SURCHARGE') return ref.status === 'COMPLETED';
  if (p.purpose === 'EXTEND') return ['CONFIRMED', 'IN_USE'].includes(ref.status)
    && ref.pending_end_at === loads(p.meta, {}).new_end && ref.pending_expires_at > now;
  return ref.status === 'PENDING_PAYMENT' && (!ref.expires_at || ref.expires_at > now);
};
const payable = (p, ref) => p.method === 'SEPAY' && exports.isOpen(p, ref);

function sandboxClient() {
  if (config.SEPAY_PG_ENV !== 'sandbox' || !config.SEPAY_MERCHANT_ID || !config.SEPAY_SECRET_KEY) return null;
  return new SePayPgClient({ env: 'sandbox', merchant_id: config.SEPAY_MERCHANT_ID, secret_key: config.SEPAY_SECRET_KEY });
}

const invoiceFor = (p) => p.paid_amount ? `${p.code}_${p.paid_amount}` : p.code;

exports.canCheckout = (p, ref, userId) => {
  return ref?.user_id === userId && payable(p, ref)
    && config.SEPAY_PG_ENV === 'sandbox' && !!config.SEPAY_MERCHANT_ID && !!config.SEPAY_SECRET_KEY;
};

exports.checkout = (p, ref, userId) => {
  if (!exports.canCheckout(p, ref, userId)) return null;
  const amount = p.amount - p.paid_amount;
  const client = sandboxClient();
  if (!client) return null;
  const { checkout } = client;
  // Mỗi lần chuyển bù có mã riêng, tải lại trang vẫn giữ cùng mã.
  const invoice = invoiceFor(p);
  const back = `${config.BASE_URL.replace(/\/$/, '')}/pay/${p.code}?payment=`;
  const fields = checkout.initOneTimePaymentFields({
    payment_method: 'BANK_TRANSFER', order_invoice_number: invoice, order_amount: amount,
    currency: 'VND', order_description: `Thanh toan HubPass ${p.code}`,
    success_url: back + 'success', error_url: back + 'error', cancel_url: back + 'cancel',
  });
  return { url: checkout.initCheckoutUrl(), fields };
};

function vnd(value) {
  if (typeof value === 'string' && /^\d+(?:\.0{1,2})?$/.test(value)) value = Number(value);
  if (!Number.isSafeInteger(value) || value <= 0) throw new BusinessError('Số tiền VND không hợp lệ');
  return value;
}

exports.handleSepayIpn = (payload) => {
  const { timestamp, notification_type, order: o, transaction: t, customer } = payload ?? {};
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0
    || (customer !== undefined && customer !== null && (typeof customer !== 'object' || Array.isArray(customer)))
    || notification_type !== 'ORDER_PAID') throw new BusinessError('IPN không hợp lệ');
  return recordGatewayPayment(o, t);
};

const isUuid = (value) => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);

function recordGatewayPayment(o, t) {
  if (o?.order_status !== 'CAPTURED'
    || t?.transaction_status !== 'APPROVED' || t.transaction_type !== 'PAYMENT'
    || o.order_currency !== 'VND' || t.transaction_currency !== 'VND'
    || (t.payment_method !== undefined && t.payment_method !== 'BANK_TRANSFER')
    || typeof t.transaction_id !== 'string' || !/^\S{1,128}$/.test(t.transaction_id)
    || typeof o.order_invoice_number !== 'string') throw new BusinessError('IPN không hợp lệ');
  const invoice = /^([A-Z0-9]+)(?:_([1-9]\d*))?$/.exec(o.order_invoice_number);
  if (!invoice) throw new BusinessError('Mã hóa đơn không hợp lệ');
  const amount = vnd(t.transaction_amount), total = vnd(o.order_amount);
  return db.tx(() => {
    const p = exports.getByCode(invoice[1]), prior = Number(invoice[2] || 0);
    if (!p || prior > p.paid_amount || total !== p.amount - prior) throw new BusinessError('Hóa đơn không khớp');
    // REST chỉ trả UUID (id). IPN có thêm transaction_id riêng.
    const uuid = isUuid(t.id) ? t.id.toLowerCase() : null;
    const seen = db.q1(`SELECT payment_id, amount FROM bank_transactions
      WHERE gateway_txn_id=? OR gateway_txn_id=? OR reference_code=?`, [t.transaction_id, uuid, uuid]);
    if (seen) {
      if (seen.payment_id !== p.id || seen.amount !== amount) throw new BusinessError('Mã giao dịch xung đột');
      return { status: 'DUPLICATE' };
    }
    if (!uuid && db.q1(`SELECT 1 FROM bank_transactions WHERE payment_id=? AND gateway='SEPAY_PG'
      AND content=? AND gateway_txn_id LIKE 'REST:%'`, [p.id, o.order_invoice_number])) {
      throw new BusinessError('Thiếu UUID để đối chiếu giao dịch REST');
    }
    if (!Number.isSafeInteger(p.paid_amount + amount)) throw new BusinessError('Tổng tiền không hợp lệ');
    // Dùng chung sổ giao dịch và luồng đối soát, không lưu dữ liệu khách hàng trong IPN.
    return exports.handleSepay({ id: t.transaction_id, gateway: 'SEPAY_PG', code: p.code, referenceCode: uuid,
      transferType: 'in', transferAmount: amount, content: o.order_invoice_number });
  });
}

// Chỉ dùng kết quả tra cứu từ máy chủ SePay. Không giữ khóa SQLite khi chờ mạng.
exports.verifySandbox = async (p) => {
  const client = sandboxClient();
  if (!client) throw new BusinessError('Chưa cấu hình Sandbox');
  const invoice = invoiceFor(p);
  const response = await client.order.retrieve(invoice);
  const order = response.data?.data;
  if (response.status !== 200 || order?.order_invoice_number !== invoice || !Array.isArray(order.transactions)
    || order.transactions.length !== 1) throw new BusinessError('Không đối chiếu được hóa đơn');
  const t = order.transactions[0];
  if (t?.payment_method !== 'BANK_TRANSFER' || !isUuid(t.id)
    || vnd(t.transaction_amount) !== p.amount - p.paid_amount) throw new BusinessError('Giao dịch không khớp');
  return db.tx(() => {
    const current = exports.get(p.id);
    if (current?.code !== p.code || current.status !== p.status || current.paid_amount !== p.paid_amount) return;
    return recordGatewayPayment(order, { ...t, transaction_id: 'REST:' + t.id });
  });
};

// ---------- webhook SePay ----------
function extractCode(payload) {
  const prefix = config.SEPAY_CODE_PREFIX.toUpperCase(), c = String(payload.code || '').trim().toUpperCase();
  const content = String(payload.content || '').replace(/[^A-Za-z0-9]/g, ' ').toUpperCase();
  const codes = new Set(content.split(/ +/).filter(t => t.startsWith(prefix) && t.length === prefix.length + 8));
  if (c) codes.add(c);
  return codes.size === 1 ? [...codes][0] : null;
}

/** Xử lý một webhook. Gửi lặp cùng payload.id cũng chỉ ghi nhận một lần. */
exports.handleSepay = (payload) => {
  const txid = String(payload.id || '').trim();
  if (!(typeof payload.id === 'string' || Number.isSafeInteger(payload.id)) || !/^\S{1,128}$/.test(txid))
    throw new BusinessError('ID giao dịch không hợp lệ');
  const amount = vnd(payload.transferAmount);
  const type = typeof payload.transferType === 'string' ? payload.transferType.toLowerCase() : '';
  if (payload.code != null && typeof payload.code !== 'string') throw new BusinessError('Mã thanh toán không hợp lệ');
  const uuid = isUuid(payload.referenceCode) ? payload.referenceCode.toLowerCase() : null;
  const text = (v) => (v === undefined || v === null ? null : String(v));
  return db.tx(() => {
    if (db.q1('SELECT 1 FROM bank_transactions WHERE gateway_txn_id=?', [txid])) return { status: 'DUPLICATE' };
    const record = (vals) => db.insert('bank_transactions', {
      ...vals, gateway_txn_id: txid, gateway: text(payload.gateway), amount, content: text(payload.content), reference_code: uuid ?? text(payload.referenceCode),
      transfer_type: type, raw_json: dumps(payload), created_at: clock.nowDb(),
    });
    if (type !== 'in') {
      record({ status: 'IGNORED', note: 'Không phải tiền vào' });
      return { status: 'IGNORED' };
    }
    const code = extractCode(payload);
    let p = code ? exports.getByCode(code) : null;
    if (!p) {
      record({ status: 'UNMATCHED', code, note: 'Không tìm thấy đơn khớp nội dung chuyển khoản' });
      notify.notifyRoles(['ADMIN'], 'PAYMENT', 'Giao dịch chưa khớp',
        `Nhận ${clock.vnd(amount)} với nội dung "${payload.content ?? 'None'}" nhưng không khớp đơn nào.`, '/admin/reconciliation');
      return { status: 'UNMATCHED' };
    }
    // Hai kênh có thể dùng ID khác nhau nhưng cùng UUID giao dịch.
    const sharedId = uuid || (isUuid(txid) ? txid.toLowerCase() : null);
    if (sharedId) {
      const seen = db.q1('SELECT payment_id, amount FROM bank_transactions WHERE reference_code=? OR gateway_txn_id=?', [sharedId, sharedId]);
      if (seen) {
        if (seen.payment_id !== p.id || seen.amount !== amount) throw new BusinessError('Mã giao dịch xung đột');
        return { status: 'DUPLICATE' };
      }
    }
    if (!Number.isSafeInteger(p.paid_amount + amount)) throw new BusinessError('Tổng tiền không hợp lệ');
    if (['PENDING', 'UNDERPAID'].includes(p.status) && !payable(p, reference(p))) {
      require('./jobs').expirePending();
      p = exports.get(p.id);
      if (!['EXPIRED', 'CANCELLED'].includes(p.status)) throw new BusinessError('Đơn không còn đủ điều kiện thanh toán');
    }
    const outcome = exports.addFunds(p, amount);
    if (outcome === 'LATE') {
      record({ status: 'LATE', code, payment_id: p.id, note: 'Chuyển sau khi đơn đã hết hạn/hủy' });
      notify.notifyRoles(['ADMIN'], 'PAYMENT', 'Thanh toán đến muộn',
        `Đơn ${p.code} nhận ${clock.vnd(amount)} sau khi hết hạn. Cần khôi phục đơn hoặc hoàn tiền.`, '/admin/reconciliation');
    } else if (outcome === 'DUP') {                         // đã thanh toán đủ, giao dịch mới là tiền thừa/trùng
      record({ status: 'OVERPAID_DUP', code, payment_id: p.id, note: 'Đơn đã thanh toán đủ, khoản này được chuyển vào danh sách hoàn tiền' });
      exports.createRefund(p.ref_type, p.ref_id, amount, 'Thanh toán trùng', { paymentId: p.id, userId: ownerOf(p) });
    } else record({ status: 'MATCHED', code, payment_id: p.id, note: p.paid_amount + amount > p.amount ? 'OVERPAID' : outcome });
    return { status: outcome, payment: p.code };
  });
};

/** Mô phỏng một webhook SePay (chỉ dùng khi phát triển) qua đúng luồng xử lý thật. */
exports.simulate = (code, amount = null, content = null) => {
  const p = exports.getByCode(code);
  if (!p) throw new BusinessError('Không tìm thấy mã thanh toán.');
  return exports.handleSepay({
    id: crypto.randomInt(1e9) + 1e6, gateway: 'SIMULATOR', transactionDate: clock.fmtDt(clock.nowDb()), accountNumber: config.SEPAY_ACCOUNT || '0000000000',
    code: null, content: content ?? `${p.code} thanh toan`, transferType: 'in', transferAmount: amount ?? p.amount - p.paid_amount, accumulated: 0,
    subAccount: config.SEPAY_VA || null, referenceCode: `SIM${crypto.randomInt(1e6)}`, description: 'Mô phỏng',
  });
};

// ---------- hoàn tiền ----------
exports.createRefund = (refType, refId, amount, reason, { paymentId = null, userId = null } = {}) => {
  if (amount <= 0) return null;
  const id = db.insert('refunds', { ref_type: refType, ref_id: refId, payment_id: paymentId, user_id: userId, amount, reason, status: 'DUE', created_at: clock.nowDb() });
  notify.notifyRoles(['ADMIN'], 'REFUND', 'Có yêu cầu hoàn tiền', `${clock.vnd(amount)} – ${reason}`, '/admin/refunds');
  return id;
};

exports.completeRefund = (id, actor, bankRef, note = '') => {
  const r = db.q1('SELECT * FROM refunds WHERE id=?', [id]);
  if (!r || r.status !== 'DUE') throw new BusinessError('Yêu cầu hoàn tiền không còn ở trạng thái chờ xử lý.');
  if (!(bankRef || '').trim()) throw new BusinessError('Vui lòng nhập mã giao dịch chuyển khoản hoàn tiền.');
  db.tx(() => {
    db.x("UPDATE refunds SET status='DONE', done_at=?, done_by=?, bank_ref=?, note=? WHERE id=?", [clock.nowDb(), actor.id, bankRef.trim(), note, id]);
    if (['booking', 'combo_order'].includes(r.ref_type)) {
      const table = REF_TABLE[r.ref_type];
      db.x(`UPDATE ${table} SET refunded_amount=refunded_amount+? WHERE id=?`, [r.amount, r.ref_id]);
      const still = db.val("SELECT COUNT(*) FROM refunds WHERE ref_type=? AND ref_id=? AND status='DUE'", [r.ref_type, r.ref_id], 0);
      const row = db.q1(`SELECT status FROM ${table} WHERE id=?`, [r.ref_id]);
      if (!still && ['CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_FACILITY', 'EXPIRED'].includes(row?.status)) {
        db.x(`UPDATE ${table} SET payment_status='REFUNDED' WHERE id=?`, [r.ref_id]);
      }
    }
    audit.log('refund.done', 'refund', id, { after: { amount: r.amount, bank_ref: bankRef }, actor });
    notify.notifyUser(r.user_id, 'REFUND', 'Đã hoàn tiền', `HubPass đã hoàn ${clock.vnd(r.amount)} cho bạn (mã GD: ${bankRef}).`, null, { email: true });
  });
};

// ---------- xử lý giao dịch chưa khớp / đến muộn ----------
const txn = (id) => db.q1('SELECT * FROM bank_transactions WHERE id=?', [id]);
const resolved = (id, actor, note, paymentId = null) => db.x(
  "UPDATE bank_transactions SET status='RESOLVED', payment_id=COALESCE(?,payment_id), resolved_by=?, resolved_at=?, note=? WHERE id=?",
  [paymentId, actor.id, clock.nowDb(), note, id]);

exports.resolveAssign = (id, paymentCode, actor) => {
  const t = txn(id);
  if (t?.status !== 'UNMATCHED') throw new BusinessError('Giao dịch không ở trạng thái chưa khớp.');
  const p = exports.getByCode(paymentCode);
  if (!p) throw new BusinessError('Không tìm thấy đơn với mã đã nhập.');
  db.tx(() => {
    const outcome = exports.addFunds(p, t.amount);
    if (outcome === 'LATE') throw new BusinessError("Đơn đó đã hết hạn/hủy. Hãy chọn 'Hoàn tiền'.");
    if (outcome === 'DUP') exports.createRefund(p.ref_type, p.ref_id, t.amount, 'Thanh toán trùng', { paymentId: p.id, userId: ownerOf(p) });
    resolved(id, actor, `Gán vào đơn ${p.code} (${outcome})`, p.id);
    audit.log('bank_tx.assign', 'bank_transaction', id, { after: { payment: p.code, outcome }, actor });
  });
};

exports.resolveRefund = (id, actor) => {
  const t = txn(id);
  if (!['UNMATCHED', 'LATE'].includes(t?.status)) throw new BusinessError('Giao dịch không cần hoàn tiền.');
  const p = t.payment_id ? exports.get(t.payment_id) : null;
  db.tx(() => {
    exports.createRefund(p ? p.ref_type : 'booking', p ? p.ref_id : 0, t.amount, `Hoàn tiền giao dịch ${t.status === 'LATE' ? 'đến muộn' : 'chưa khớp'}`,
      { paymentId: p?.id ?? null, userId: p ? ownerOf(p) : null });
    resolved(id, actor, 'Chuyển sang danh sách hoàn tiền');
    audit.log('bank_tx.refund', 'bank_transaction', id, { actor });
  });
};

/** Khôi phục đơn đã hết hạn nếu phòng còn trống, rồi ghi nhận khoản tiền đến muộn. */
exports.resolveRestore = (id, actor) => {
  const t = txn(id);
  if (t?.status !== 'LATE' || !t.payment_id) throw new BusinessError('Giao dịch không ở trạng thái đến muộn.');
  const p = exports.get(t.payment_id);
  db.tx(() => {
    bookings.restoreForPayment(p);
    const restored = reference(p);
    db.x("UPDATE payments SET status='PENDING', expires_at=? WHERE id=?", [restored.expires_at, p.id]);
    const outcome = exports.addFunds(exports.get(p.id), t.amount);
    resolved(id, actor, `Khôi phục đơn (${outcome})`);
    audit.log('bank_tx.restore', 'bank_transaction', id, { after: { payment: p.code, outcome }, actor });
  });
};

exports.ignoreTx = (id, actor, note = '') => {
  db.x("UPDATE bank_transactions SET status='IGNORED', resolved_by=?, resolved_at=?, note=? WHERE id=? AND status IN ('UNMATCHED','LATE')",
    [actor.id, clock.nowDb(), note || 'Bỏ qua', id]);
  audit.log('bank_tx.ignore', 'bank_transaction', id, { reason: note, actor });
};

'use strict';
/** Thanh toán: tạo giao dịch, QR SePay, webhook (xác minh, chống trùng), đối soát, hoàn tiền. */
const crypto = require('node:crypto');
const clock = require('../clock');
const config = require('../config');
const db = require('../db');
const audit = require('./audit');
const bookings = require('./bookings');
const combos = require('./combos');
const fnb = require('./fnb');
const notify = require('./notify');
const { dumps, loads, toInt, urlencode, ValueError } = require('../py');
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

exports.qrInfo = (p) => {
  const remaining = Math.max(0, p.amount - p.paid_amount), configured = !!(config.SEPAY_BANK && config.SEPAY_ACCOUNT);
  return {
    code: p.code, amount: p.amount, remaining, bank: config.SEPAY_BANK, account: config.SEPAY_ACCOUNT, configured,
    url: configured ? 'https://qr.sepay.vn/img?' + urlencode({ acc: config.SEPAY_ACCOUNT, bank: config.SEPAY_BANK, amount: remaining, des: p.code }) : null,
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
  if (!['PENDING', 'UNDERPAID'].includes(p.status)) throw new BusinessError('Khoản thanh toán này không còn ở trạng thái chờ thu.');
  db.x("UPDATE payments SET method='CASH', shift_id=?, created_by=COALESCE(created_by,?) WHERE id=?", [shift.id, staff.id, p.id]);
  p = exports.get(p.id);
  const remaining = p.amount - p.paid_amount;
  audit.log('payment.cash', 'payment', p.id, { after: { amount: remaining, code: p.code }, actor: staff });
  return exports.addFunds(p, remaining, 'CASH');
};

// ---------- webhook SePay ----------
function extractCode(payload) {
  const prefix = config.SEPAY_CODE_PREFIX.toUpperCase(), c = String(payload.code || '').trim().toUpperCase();
  if (c) return c;
  const content = String(payload.content || '').replace(/[^A-Za-z0-9]/g, ' ').toUpperCase();
  return (content.match(/[A-Z0-9]{6,20}/g) || []).find((t) => t.startsWith(prefix) && t.length === prefix.length + 8) ?? null;
}

/** Xử lý một webhook. Gửi lặp cùng payload.id cũng chỉ ghi nhận một lần. */
exports.handleSepay = (payload) => {
  const txid = String(payload.id || '').trim();
  if (!txid) throw new BusinessError('Thiếu id giao dịch');
  let amount;
  try { amount = toInt(payload.transferAmount || 0); }
  catch (e) { if (e instanceof ValueError) throw new BusinessError('Số tiền không hợp lệ'); throw e; }
  const type = String(payload.transferType || '').toLowerCase();
  const text = (v) => (v === undefined || v === null ? null : String(v));
  return db.tx(() => {
    if (db.q1('SELECT 1 FROM bank_transactions WHERE gateway_txn_id=?', [txid])) return { status: 'DUPLICATE' };
    const record = (vals) => db.insert('bank_transactions', {
      ...vals, gateway_txn_id: txid, gateway: text(payload.gateway), amount, content: text(payload.content), reference_code: text(payload.referenceCode),
      transfer_type: type, raw_json: dumps(payload), created_at: clock.nowDb(),
    });
    if (type !== 'in' || amount <= 0) {
      record({ status: 'IGNORED', note: 'Không phải tiền vào' });
      return { status: 'IGNORED' };
    }
    const code = extractCode(payload), p = code ? exports.getByCode(code) : null;
    if (!p) {
      record({ status: 'UNMATCHED', code, note: 'Không tìm thấy đơn khớp nội dung chuyển khoản' });
      notify.notifyRoles(['ADMIN'], 'PAYMENT', 'Giao dịch chưa khớp',
        `Nhận ${clock.vnd(amount)} với nội dung "${payload.content ?? 'None'}" nhưng không khớp đơn nào.`, '/admin/reconciliation');
      return { status: 'UNMATCHED' };
    }
    const outcome = exports.addFunds(p, amount);
    if (outcome === 'LATE') {
      record({ status: 'LATE', code, payment_id: p.id, note: 'Chuyển sau khi đơn đã hết hạn/hủy' });
      notify.notifyRoles(['ADMIN'], 'PAYMENT', 'Thanh toán đến muộn',
        `Đơn ${p.code} nhận ${clock.vnd(amount)} sau khi hết hạn. Cần khôi phục đơn hoặc hoàn tiền.`, '/admin/reconciliation');
    } else if (outcome === 'DUP') {                         // đã thanh toán đủ, giao dịch mới là tiền thừa/trùng
      record({ status: 'OVERPAID_DUP', code, payment_id: p.id, note: 'Đơn đã thanh toán đủ, khoản này được chuyển vào danh sách hoàn tiền' });
      exports.createRefund(p.ref_type, p.ref_id, amount, 'Thanh toán trùng', { paymentId: p.id, userId: ownerOf(p) });
    } else record({ status: 'MATCHED', code, payment_id: p.id, note: outcome });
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
    subAccount: null, referenceCode: `SIM${crypto.randomInt(1e6)}`, description: 'Mô phỏng',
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
    db.x("UPDATE payments SET status='PENDING' WHERE id=?", [p.id]);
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

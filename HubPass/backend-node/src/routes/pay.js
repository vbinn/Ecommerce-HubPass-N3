'use strict';
/** Trang thanh toán SePay (QR), webhook SePay, mô phỏng thanh toán khi phát triển. */
const clock = require('../clock');
const config = require('../config');
const db = require('../db');
const qr = require('../qr');
const access = require('../services/access');
const { flash } = require('../context');
const { abort, json, redirect, render } = require('../http');
const { loginRequired, requireRoles, safeEqual, STAFF_ROLES } = require('../security');
const audit = require('../services/audit');
const payments = require('../services/payments');
const shifts = require('../services/shifts');
const { BusinessError, REF_TABLE } = require('../services/common');
const { back, guard } = require('./helpers');

/** Khoản thanh toán + đối tượng liên quan; chỉ chủ đơn hoặc nhân viên được xem (chống IDOR). */
function load(c) {
  const p = payments.getByCode(c.params.code);
  if (!p) abort(404);
  const ref = db.q1(`SELECT * FROM ${REF_TABLE[p.ref_type]} WHERE id=?`, [p.ref_id]);
  if (!ref || (!STAFF_ROLES.includes(c.user.role) && ref.user_id !== c.user.id)) abort(404);
  return [p, ref];
}

function success(c) {
  const [p, ref] = load(c);
  if (ref.user_id !== c.user.id) abort(404);
  if (p.status !== 'PAID') return redirect(`/pay/${p.code}`);

  const combo = p.ref_type === 'combo_order', room = p.ref_type === 'booking';
  const list = combo ? '/me/combos' : '/me/bookings';
  const bookingCode = room ? ref.code : ref.booking_id
    ? db.val('SELECT code FROM bookings WHERE id=? AND user_id=?', [ref.booking_id, c.user.id]) : null;
  const detail = combo ? `${list}/${ref.code}` : bookingCode ? `${list}/${bookingCode}` : null;
  const name = room ? db.val('SELECT name FROM rooms WHERE id=?', [ref.room_id])
    : combo ? db.val('SELECT name FROM combos WHERE id=?', [ref.combo_id]) : 'Đồ ăn và thức uống';
  const hasTicket = ['BOOKING', 'COMBO'].includes(p.purpose);
  const active = hasTicket && ['CONFIRMED', 'IN_USE'].includes(ref.status)
    ? access.activeCode(combo ? 'combo' : 'booking', ref.id) : null;
  const ticket = active && active.valid_until >= clock.nowDb() ? active : null;
  const page = render('pay/success.html', {
    p, ref, name, detail, list, hasTicket, ticket,
    qr_svg: ticket ? qr.toSvg(access.qrPayload(ticket.code), { scale: 5 }) : null,
  });
  return { ...page, headers: { 'Cache-Control': 'private, no-store' } };
}

function pay(c) {
  const [p, ref] = load(c), staff = STAFF_ROLES.includes(c.user.role) && c.user.id !== ref.user_id;
  if (!staff && p.status === 'PAID' && ['BOOKING', 'COMBO'].includes(p.purpose)) return redirect(`/pay/${p.code}/success`);
  let desc, backUrl;
  if (p.ref_type === 'booking') {
    const room = db.q1('SELECT * FROM rooms WHERE id=?', [ref.room_id]);
    desc = { EXTEND: 'Gia hạn: ', SURCHARGE: 'Phụ phí quá giờ: ' }[p.purpose] ?? '';
    desc += room.name + (ref.seat_codes ? ` · ghế ${ref.seat_codes.replaceAll(',', ', ')}` : '');
    backUrl = staff ? `/staff/booking/${ref.code}` : `/me/bookings/${ref.code}`;
  } else if (p.ref_type === 'combo_order') {
    desc = db.val('SELECT name FROM combos WHERE id=?', [ref.combo_id]) + (ref.seat_codes ? ` · ghế ${ref.seat_codes}` : '');
    backUrl = staff ? '/staff/combos' : `/me/combos/${ref.code}`;
  } else {
    desc = 'Đồ ăn và thức uống';
    backUrl = staff ? '/staff/fnb' : '/me/bookings';
  }
  if (p.status === 'PAID') {
    flash('Khoản thanh toán này đã hoàn tất.', 'success');
    return redirect(backUrl);
  }
  const open = payments.isOpen(p, ref);
  const expiry = [p.expires_at, p.purpose === 'EXTEND' ? ref.pending_expires_at : ref.expires_at].filter(Boolean).sort()[0];
  const end = expiry ? clock.fromDb(expiry) : null;
  const left = end ? Math.max(0, (end - clock.now()) / 1000) : 0;
  const duration = end ? Math.max(left, (end - clock.fromDb(p.created_at)) / 1000) : 0;
  const info = payments.qrInfo(p, ref);
  const result = c.args.get('payment');
  const verifying = ['success', 'checking'].includes(result) && payments.canCheckout(p, ref, c.user.id);
  const checkout = verifying ? null : payments.checkout(p, ref, c.user.id);
  if (result === 'error') flash('SePay báo lỗi thanh toán. Vui lòng kiểm tra trạng thái đơn.', 'error');
  if (result === 'cancel') flash('Bạn đã hủy thao tác trên SePay.', 'info');
  const page = render('pay/pay.html', { p, desc, info, open, left, duration, back: backUrl, ref, checkout, verifying,
    sandbox: config.SEPAY_PG_ENV === 'sandbox' || config.DEV_SIMULATOR });
  return { ...page, headers: { 'Cache-Control': 'private, no-store' } };
}

function simulate(c) {
  if (!config.DEV_SIMULATOR) abort(404);
  const [p, ref] = load(c), remaining = p.amount - p.paid_amount;
  if (!payments.isOpen(p, ref) || p.method !== 'SEPAY') return redirect(`/pay/${p.code}`);
  const amount = { short: Math.max(1000, Math.floor(Math.floor(remaining / 2) / 1000) * 1000), over: remaining + 10000 }[c.form.get('mode')] ?? remaining;
  const to = () => redirect(`/pay/${c.params.code}`);
  return guard(() => {
    const res = payments.simulate(c.params.code, amount);
    flash(`Đã mô phỏng webhook SePay: nhận ${clock.vnd(amount)} → kết quả ${res.status}.`, 'info');
    return to();
  }, to);
}

/** Nhân viên thu tiền mặt cho một khoản đang chờ (ví dụ phụ phí quá giờ, khách vãng lai). */
function cash(c) {
  const p = payments.getByCode(c.params.code);
  if (!p) abort(404);
  guard(() => { payments.payCash(p, c.user, shifts.requireOpen(c.user)); flash('Đã ghi nhận thu tiền mặt.', 'success'); }, () => {});
  return back('/staff');
}

/** Webhook SePay. Xác thực header "Authorization: Apikey <KEY>". Nhận lặp cùng id giao dịch cũng chỉ ghi một lần. */
function webhook(c) {
  if (!config.SEPAY_API_KEY) return json({ success: false, message: 'Webhook chưa được cấu hình SEPAY_API_KEY' }, 503);
  if (!safeEqual(c.headers.authorization || '', `Apikey ${config.SEPAY_API_KEY}`)) {
    audit.log('webhook.rejected', 'sepay', null, { reason: 'Sai API key', actor: { id: null, role: 'SYSTEM' } });
    return json({ success: false, message: 'Unauthorized' }, 401);
  }
  if (!c.json || typeof c.json !== 'object' || Array.isArray(c.json)) return json({ success: false, message: 'Payload không hợp lệ' }, 400);
  const { accountNumber, subAccount } = c.json;
  if (!config.SEPAY_ACCOUNT || typeof accountNumber !== 'string' || accountNumber.trim() !== config.SEPAY_ACCOUNT ||
      (config.SEPAY_VA && (typeof subAccount !== 'string' || subAccount.trim() !== config.SEPAY_VA))) {
    audit.log('webhook.rejected', 'sepay', null, { reason: 'Sai tài khoản nhận', actor: system });
    return json({ success: false, message: 'Sai tài khoản nhận' }, 400);
  }
  try { return json({ success: true, result: payments.handleSepay(c.json).status }); }
  catch (e) { if (e instanceof BusinessError) return json({ success: false, message: e.message }, 400); throw e; }
}

const system = { id: null, role: 'SYSTEM' };
const pendingChecks = new Set();

// Router đồng bộ trả 202, trình duyệt tiếp tục đọc trạng thái qua API hiện có.
function verify(c) {
  const [p, ref] = load(c);
  if (ref.user_id !== c.user.id) abort(404);
  if (!payments.canCheckout(p, ref, c.user.id)) return json({ accepted: false }, 409);
  if (!pendingChecks.has(p.id)) {
    pendingChecks.add(p.id);
    payments.verifySandbox(p).then((result) => {
      if (result) audit.log('payment.verified', 'payment', p.id, { after: { status: result.status }, actor: system });
    }).catch((e) => {
      audit.log('payment.verify_failed', 'payment', p.id, {
        reason: e instanceof BusinessError ? e.message : 'Lỗi tra cứu Sandbox', actor: system,
      });
    }).catch(() => console.error('Không ghi được nhật ký xác minh SePay'))
      .finally(() => setTimeout(() => pendingChecks.delete(p.id), 10000).unref());
  }
  return json({ accepted: true }, 202);
}

function sepayIpn(c) {
  const key = config.SEPAY_IPN_SECRET_KEY;
  if (!key || config.SEPAY_PG_ENV !== 'sandbox') {
    audit.log('webhook.rejected', 'sepay-ipn', null, { reason: 'IPN Sandbox chưa cấu hình', actor: system, after: { http: 503 } });
    return json({ success: false }, 503);
  }
  if (!safeEqual(c.headers['x-secret-key'] || '', key)) {
    audit.log('webhook.rejected', 'sepay-ipn', null, { reason: 'Sai khóa IPN', actor: system, after: { http: 401 } });
    return json({ success: false }, 401);
  }
  const invoice = c.json?.order?.order_invoice_number;
  const id = typeof invoice === 'string' && /^[A-Z0-9_]{1,64}$/.test(invoice) ? invoice : null;
  try {
    db.tx(() => {
      const result = payments.handleSepayIpn(c.json);
      audit.log('webhook.processed', 'sepay-ipn', id, { actor: system, after: { http: 200, status: result.status } });
    });
    return json({ success: true });
  } catch (e) {
    const http = e instanceof BusinessError ? 400 : 500;
    audit.log('webhook.rejected', 'sepay-ipn', id, {
      actor: system, reason: http === 400 ? e.message : 'Lỗi xử lý IPN', after: { http },
    });
    if (e instanceof BusinessError) return json({ success: false, message: e.message }, 400);
    return json({ success: false }, 500);
  }
}

module.exports = (r) => {
  r.post('/webhooks/sepay-ipn', sepayIpn);
  r.get('/pay/:code', loginRequired(pay));
  r.get('/pay/:code/success', loginRequired(success));
  r.post('/pay/:code/verify', loginRequired(verify));
  r.post('/pay/:code/simulate', loginRequired(simulate));
  r.post('/pay/:code/cash', requireRoles('RECEPTION', 'ADMIN')(cash));
  r.post('/webhooks/sepay', webhook);
};

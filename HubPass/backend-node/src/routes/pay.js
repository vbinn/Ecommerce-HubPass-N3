'use strict';
/** Trang thanh toán SePay (QR), webhook SePay, mô phỏng thanh toán khi phát triển. */
const clock = require('../clock');
const config = require('../config');
const db = require('../db');
const qr = require('../qr');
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
  if (!STAFF_ROLES.includes(c.user.role) && ref?.user_id !== c.user.id) abort(404);
  return [p, ref];
}

function pay(c) {
  const [p, ref] = load(c), staff = STAFF_ROLES.includes(c.user.role) && c.user.id !== ref.user_id;
  let desc, backUrl;
  if (p.ref_type === 'booking') {
    const room = db.q1('SELECT * FROM rooms WHERE id=?', [ref.room_id]);
    desc = { EXTEND: 'Gia hạn: ', SURCHARGE: 'Phụ phí quá giờ: ' }[p.purpose] ?? '';
    desc += `${room.name} · ${clock.fmtDt(ref.start_at)} – ${clock.fmtTime(ref.end_at)}${ref.seat_codes ? ` · ghế ${ref.seat_codes.replaceAll(',', ', ')}` : ''}`;
    backUrl = staff ? `/staff/booking/${ref.code}` : `/me/bookings/${ref.code}`;
  } else if (p.ref_type === 'combo_order') {
    desc = `${db.val('SELECT name FROM combos WHERE id=?', [ref.combo_id])} · ngày ${clock.fmtDayStr(ref.use_date)}${ref.seat_codes ? ` · ghế ${ref.seat_codes}` : ''}`;
    backUrl = staff ? '/staff/combos' : `/me/combos/${ref.code}`;
  } else {
    desc = `Đồ ăn/nước ${ref.code}`;
    backUrl = staff ? '/staff/fnb' : '/me/bookings';
  }
  if (p.status === 'PAID') {
    flash('Khoản thanh toán này đã hoàn tất.', 'success');
    return redirect(backUrl);
  }
  const left = p.expires_at ? Math.max(0, Math.trunc((clock.fromDb(p.expires_at) - clock.now()) / 1000)) : 0, info = payments.qrInfo(p);
  return render('pay/pay.html', { p, desc, info, left, back: backUrl, ref, fallback: info.url ? null : qr.toSvg(`${p.code}|${p.amount}`, { scale: 5 }) });
}

function simulate(c) {
  if (!config.DEV_SIMULATOR) abort(404);
  const [p] = load(c), remaining = p.amount - p.paid_amount;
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
  try { return json({ success: true, result: payments.handleSepay(c.json).status }); }
  catch (e) { if (e instanceof BusinessError) return json({ success: false, message: e.message }, 400); throw e; }
}

module.exports = (r) => {
  r.get('/pay/:code', loginRequired(pay));
  r.post('/pay/:code/simulate', loginRequired(simulate));
  r.post('/pay/:code/cash', requireRoles('RECEPTION', 'ADMIN')(cash));
  r.post('/webhooks/sepay', webhook);
};

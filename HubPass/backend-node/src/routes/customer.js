'use strict';
/** Khu vực khách hàng: giỏ đặt, đơn của tôi, vé QR, gia hạn, hủy, đổi lịch, đánh giá, combo, thành viên, thông báo. */
const clock = require('../clock');
const config = require('../config');
const db = require('../db');
const qr = require('../qr');
const { flash, takeFlashes } = require('../context');
const { abort, redirect, render } = require('../http');
const { cut } = require('../py');
const { checkPassword, hashPassword, loginRequired, requireRoles } = require('../security');
const { safe } = require('../templates');
const access = require('../services/access');
const audit = require('../services/audit');
const availability = require('../services/availability');
const bookings = require('../services/bookings');
const combos = require('../services/combos');
const fnb = require('../services/fnb');
const loyalty = require('../services/loyalty');
const payments = require('../services/payments');
const pricing = require('../services/pricing');
const settings = require('../services/settings');
const { BusinessError } = require('../services/common');
const { back, getRoom, guard, intArg, isLocal, parseRange, qtyLines, safeNext, scopeFor } = require('./helpers');
const seatMap = require('../services/seats');
const vouchers = require('../services/vouchers');
const { newPasswordError, profileFields } = require('./auth');

const text = (f, k, n) => cut(f.get(k, '').trim(), n);
const qrSvg = (code) => safe(qr.toSvg(access.qrPayload(code), { scale: 5 }));
const needVerify = (c) => config.REQUIRE_EMAIL_VERIFICATION && !c.user.email_verified;
function checkVerified(c) {
  if (needVerify(c)) throw new BusinessError('Vui lòng xác minh email trước khi đặt/mua (vào Tài khoản → gửi lại email xác minh).');
}
/** Đơn của chính khách đang đăng nhập; đơn của người khác trả 404 (chống IDOR). */
function ownBooking(c) {
  const b = bookings.getByCode(c.params.code);
  if (!b || b.user_id !== c.user.id) abort(404);
  return b;
}

// ---------- tổng quan, hồ sơ ----------
function me(c) {
  const u = c.user, now = clock.nowDb();
  const tier = loyalty.tierFor(u), [nxt, need] = loyalty.nextTier(u);
  const tier_pct = loyalty.tierProgress(u, tier, nxt);
  return render('customer/me.html', {
    tier, nxt, need, tier_pct,
    redeem_points: settings.getInt('redeem_points'),
    redeem_value: settings.getInt('redeem_value'),
    card: safe(qr.toSvg(`MEMBER:${u.member_code ?? 'None'}`, { scale: 4, border: 2 })),
    done_count: db.val("SELECT COUNT(*) FROM bookings WHERE user_id=? AND status='COMPLETED'", [u.id], 0),
    wish_count: db.val('SELECT COUNT(*) FROM wishlist WHERE user_id=?', [u.id], 0),
    upcoming: db.q("SELECT b.*, r.name AS room_name, r.floor AS room_floor, t.name AS type_name FROM bookings b JOIN rooms r ON r.id=b.room_id JOIN room_types t ON t.id=r.type_id WHERE b.user_id=? AND b.status IN ('CONFIRMED','IN_USE','PENDING_PAYMENT') "
      + "AND (b.status!='PENDING_PAYMENT' OR b.expires_at>?) ORDER BY b.start_at LIMIT 5", [u.id, now]),
    combos: db.q("SELECT o.*, c.name AS combo_name FROM combo_orders o JOIN combos c ON c.id=o.combo_id WHERE o.user_id=? AND o.status IN ('CONFIRMED','IN_USE') ORDER BY o.use_date LIMIT 3", [u.id]),
    vouchers: db.q("SELECT code, description, ends_at FROM vouchers WHERE active=1 AND starts_at<=? AND ends_at>=? AND (owner_user_id=? OR (owner_user_id IS NULL AND is_public=1)) ORDER BY CASE WHEN owner_user_id=? THEN 0 ELSE 1 END, ends_at LIMIT 3", [now, now, u.id, u.id]),
    notifs: db.q('SELECT id, title, body, created_at, read_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 3', [u.id]),
  });
}

function profile(c) {
  if (c.method === 'GET') {
    // Chỉ lấy thông báo của hai form này, giữ các thông báo khác cho base.html.
    const messages = takeFlashes(), notices = {};
    for (let i = messages.length - 1; i >= 0; i--) {
      const [category, message] = messages[i];
      const [form, kind] = category.split(':');
      if (form !== 'profile' && form !== 'password') continue;
      notices[form] ??= { kind, message };
      messages.splice(i, 1);
    }
    return render('customer/profile.html', { notices });
  }
  const { name, phone, nameError, phoneError } = profileFields(c.form);
  if (nameError || phoneError) flash(nameError || phoneError, 'profile:error');
  else {
    db.x('UPDATE users SET full_name=?, phone=? WHERE id=?', [name, phone, c.user.id]);
    audit.log('auth.update_profile', 'user', c.user.id);
    flash('Đã cập nhật hồ sơ.', 'profile:success');
  }
  return redirect('/me/profile');
}

function changePassword(c) {
  const old = c.form.get('old', ''), password = c.form.get('password', '');
  const err = !checkPassword(c.user.password_hash, old) ? 'Mật khẩu hiện tại không đúng.'
    : password === old ? 'Mật khẩu mới phải khác mật khẩu hiện tại.'
    : newPasswordError(c.form);
  if (err) flash(err, 'password:error');
  else {
    db.x('UPDATE users SET password_hash=? WHERE id=?', [hashPassword(password), c.user.id]);
    audit.log('auth.change_password', 'user', c.user.id);
    flash('Đã đổi mật khẩu.', 'password:success');
  }
  return redirect('/me/profile');
}

// ---------- giỏ đặt ----------
function book(c) {
  const src = c.method === 'POST' ? c.form : c.args;
  return guard(() => {
    const room = getRoom(intArg(src, 'room')), [start, end] = parseRange(src.get('date'), src.get('start'), src.get('hours')), [scope, seats] = scopeFor(room, src);
    const seatCodes = scope === 'SEATS' ? seatMap.parse(src.get('seat_codes')) : [];
    const people = scope === 'SEATS' ? seats : intArg(src, 'people', 1, 1, room.capacity);
    if (c.method === 'POST') {
      const done = guard(() => {
        checkVerified(c);
        const b = bookings.createHold(room, start, end, { user: c.user, scope, seats, people, seatCodes, voucherCode: src.get('voucher', '').trim() || null, addons: qtyLines(src),
          notes: text(src, 'notes', 300) || null });
        if (b.status === 'CONFIRMED') {
          flash('Đặt phòng thành công!', 'success');
          return redirect(`/me/bookings/${b.code}`);
        }
        return redirect(`/pay/${payments.activeFor('booking', b.id, 'BOOKING').code}`);
      }, () => null);
      if (done) return done;
    }
    let err = null;
    try { availability.validateWindow(start, end); availability.checkAvailable(room, start, end, scope, seats); if (scope === 'SEATS') seatMap.assign(room, start, end, seats, seatCodes); }
    catch (e) { if (!(e instanceof BusinessError)) throw e; err = e.message; }
    const q = pricing.quote(room, start, end, scope, seats, c.user);
    return render('customer/book.html', {
      my_vouchers: vouchers.listFor(c.user, 'BOOKING', q.base_amount - q.promo_discount),
      room, start, end, scope, seats, people, seat_codes: seatCodes, err, q, items: fnb.menu(), fee: settings.getInt('delivery_fee'),
      src, hours: src.get('hours') || '1', need_verify: needVerify(c), hold: settings.getInt('hold_minutes'), cancel_hours: settings.getInt('cancel_full_hours'),
      pend: db.val("SELECT COUNT(*) FROM bookings WHERE user_id=? AND status='PENDING_PAYMENT' AND expires_at>?", [c.user.id, clock.nowDb()], 0),
    });
  }, () => redirect('/rooms'));
}

// ---------- đơn của tôi ----------
const TABS = { upcoming: "b.status IN ('PENDING_PAYMENT','CONFIRMED','IN_USE')", done: "b.status='COMPLETED'",
  closed: "b.status IN ('EXPIRED','NO_SHOW','CANCELLED_BY_CUSTOMER','CANCELLED_BY_FACILITY')" };
function myBookings(c) {
  const tab = c.args.get('tab', 'upcoming'), cond = Object.hasOwn(TABS, tab) ? TABS[tab] : '1=1';
  return render('customer/bookings.html', { tab, rows: db.q(`SELECT b.*, r.name AS room_name FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE b.user_id=? AND ${cond} `
    + "AND NOT (b.status='PENDING_PAYMENT' AND b.expires_at<=?) ORDER BY b.start_at DESC LIMIT 100", [c.user.id, clock.nowDb()]) });
}

function bookingDetail(c) {
  const b = ownBooking(c), d = bookings.detail(b), live = ['CONFIRMED', 'IN_USE'].includes(b.status), ok = b.status === 'CONFIRMED', paid = b.payment_status === 'PAID';
  const [pct, refund] = ok ? bookings.refundPreview(b) : [0, 0];
  return render('customer/booking_detail.html', {
    b, d, pct, refund, qr_svg: d.code && live ? qrSvg(d.code.code) : null,
    pend: d.payments.find((p) => ['PENDING', 'UNDERPAID'].includes(p.status) && ['BOOKING', 'EXTEND'].includes(p.purpose)) ?? null,
    can_review: b.status === 'COMPLETED' && !d.review, can_extend: live && paid,
    can_resched: ok && paid && b.reschedule_count < settings.getInt('reschedule_free_count')
      && clock.fromDb(b.start_at) - clock.now() >= settings.getInt('reschedule_min_hours') * clock.HOUR,
    items: b.status === 'IN_USE' ? fnb.menu() : [], fee: settings.getInt('delivery_fee'), step: settings.getInt('slot_minutes'), today: clock.localToday(),
  });
}

/** Hành động trên đơn của tôi: fn trả về đường dẫn chuyển tới, hoặc không trả gì để quay lại trang đơn. */
const onBooking = (fn) => (c) => {
  const b = ownBooking(c), detail = `/me/bookings/${c.params.code}`;
  return redirect(guard(() => fn(c, b), () => null) || detail);
};
const cancelBooking = onBooking((c, b) => {
  const refund = bookings.cancel(b, c.user, false, text(c.form, 'reason', 200));
  flash(refund ? `Đã hủy đơn. Hoàn tiền dự kiến: ${clock.vnd(refund)}.` : 'Đã hủy đơn.', 'success');
});
const extendBooking = onBooking((c, b) => `/pay/${bookings.extend(b, intArg(c.form, 'minutes', 0)).code}`);
const rescheduleBooking = onBooking((c, b) => {
  const [start] = parseRange(c.form.get('date'), c.form.get('start'), '1'), diff = bookings.reschedule(b, start, c.user), now = bookings.getByCode(b.code).seat_codes;
  if (now !== b.seat_codes) flash(`Ghế cũ không trống ở giờ mới, hệ thống xếp cho bạn ghế ${now.replaceAll(',', ', ')}.`, 'warn');
  flash(`Đã đổi lịch.${diff ? ` Chênh lệch ${clock.vnd(diff)} sẽ được hoàn.` : ''}`, 'success');
});
const review = onBooking((c, b) => {
  const rating = intArg(c.form, 'rating', 0, 0, 5);
  if (b.status !== 'COMPLETED' || db.q1('SELECT 1 FROM reviews WHERE booking_id=?', [b.id])) throw new BusinessError('Chỉ đánh giá được đơn đã hoàn tất và chỉ một lần.');
  if (rating < 1) throw new BusinessError('Vui lòng chọn số sao.');
  db.insert('reviews', { user_id: c.user.id, room_id: b.room_id, booking_id: b.id, rating, comment: text(c.form, 'comment', 1000), created_at: clock.nowDb() });
  flash('Cảm ơn bạn đã đánh giá!', 'success');
});
const orderFood = onBooking((c, b) => `/pay/${payments.get(fnb.orderForActiveBooking(c.user, b, qtyLines(c.form))).code}`);

// ---------- combo ----------
function buyCombo(c) {
  const day = c.form.get('date', '');
  return guard(() => {
    checkVerified(c);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new BusinessError('Vui lòng chọn ngày sử dụng hợp lệ.');
    const [o, p] = combos.createOrder(intArg(c.form, 'combo'), day, { user: c.user, voucherCode: c.form.get('voucher', '').trim() || null,
      seatCodes: seatMap.parse(c.form.get('seat')) });
    return redirect(o.status === 'CONFIRMED' ? `/me/combos/${o.code}` : `/pay/${p.code}`);
  }, () => redirect(`/combos?date=${encodeURIComponent(day)}`));
}
const myCombos = (c) => render('customer/combos.html', { rows: db.q(
  "SELECT o.*, c.name AS combo_name FROM combo_orders o JOIN combos c ON c.id=o.combo_id WHERE o.user_id=? AND NOT (o.status='PENDING_PAYMENT' AND o.expires_at<=?) "
  + 'ORDER BY o.use_date DESC, o.id DESC LIMIT 100', [c.user.id, clock.nowDb()]) });
function ownCombo(c) {
  const o = db.q1('SELECT o.*, c.name AS combo_name, c.drink_name, c.description FROM combo_orders o JOIN combos c ON c.id=o.combo_id WHERE o.code=?', [c.params.code.toUpperCase()]);
  if (!o || o.user_id !== c.user.id) abort(404);
  return o;
}
function comboDetail(c) {
  const o = ownCombo(c), ac = access.activeCode('combo', o.id);
  return render('customer/combo_detail.html', { c: combos.withEnd(o), ac, qr_svg: ac && ['CONFIRMED', 'IN_USE'].includes(o.status) ? qrSvg(ac.code) : null, pend: payments.activeFor('combo_order', o.id) });
}
function cancelCombo(c) {
  const o = ownCombo(c);
  guard(() => {
    const amt = combos.cancel(o, c.user, false, cut(c.form.get('reason', ''), 200));
    flash(amt ? `Đã hủy combo. Hoàn tiền dự kiến: ${clock.vnd(amt)}.` : 'Đã hủy combo.', 'success');
  }, () => {});
  return redirect(`/me/combos/${c.params.code}`);
}

// ---------- thành viên ----------
function membership(c) {
  const u = c.user, [nxt, need] = loyalty.nextTier(u), now = clock.nowDb();
  const tier = loyalty.tierFor(u);
  const tier_pct = nxt ? Math.max(0, Math.min(100, Math.round((u.total_spent / Math.max(1, nxt.min_spent)) * 100))) : 100;
  return render('customer/membership.html', {
    tier, tiers: loyalty.tiers(), nxt, need, tier_pct,
    redeem_points: settings.getInt('redeem_points'), redeem_value: settings.getInt('redeem_value'),
    card: safe(qr.toSvg(`MEMBER:${u.member_code ?? 'None'}`, { scale: 4, border: 2 })),
    txs: db.q('SELECT * FROM loyalty_transactions WHERE user_id=? ORDER BY id DESC LIMIT 30', [u.id]),
    mine: db.q('SELECT * FROM vouchers WHERE owner_user_id=? AND active=1 AND ends_at>=? ORDER BY ends_at', [u.id, now]),
    used: db.q("SELECT vu.*, v.code FROM voucher_usages vu JOIN vouchers v ON v.id=vu.voucher_id WHERE vu.user_id=? AND vu.status='USED' ORDER BY vu.id DESC LIMIT 20", [u.id]),
    pub: db.q('SELECT * FROM vouchers WHERE active=1 AND is_public=1 AND starts_at<=? AND ends_at>=?', [now, now]),
  });
}
function redeem(c) {
  guard(() => {
    const [code, value] = db.tx(() => loyalty.redeem(c.user.id));
    flash(`Đã đổi điểm lấy voucher ${code} (${clock.vnd(value)}). Dùng được ở bước đặt phòng.`, 'success');
  }, () => {});
  return redirect('/me/membership');
}

// ---------- thông báo, yêu thích ----------
const notifications = (c) => render('customer/notifications.html', { rows: db.q('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100', [c.user.id]) });
function readAll(c) {
  db.x('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL', [clock.nowDb(), c.user.id]);
  return redirect('/me/notifications');
}
function notifGo(c) {
  const n = db.q1('SELECT * FROM notifications WHERE id=? AND user_id=?', [+c.params.id, c.user.id]);
  if (!n) abort(404);
  db.x('UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=?', [clock.nowDb(), n.id]);
  return redirect(n.link && isLocal(n.link) ? n.link : '/me/notifications');
}
function toggleWish(c) {
  const room = getRoom(+c.params.id), key = [c.user.id, room.id];
  if (db.q1('SELECT 1 FROM wishlist WHERE user_id=? AND room_id=?', key)) {
    db.x('DELETE FROM wishlist WHERE user_id=? AND room_id=?', key);
    flash('Đã bỏ khỏi danh sách yêu thích.', 'info');
  } else {
    db.insert('wishlist', { user_id: c.user.id, room_id: room.id, created_at: clock.nowDb() });
    flash('Đã thêm vào danh sách yêu thích.', 'success');
  }
  return redirect(safeNext(`/rooms/${room.id}`));
}
const wishlist = (c) => render('customer/wishlist.html', { rows: db.q('SELECT r.*, t.name AS type_name, t.price_per_hour, t.booking_mode FROM wishlist w JOIN rooms r ON r.id=w.room_id '
  + 'JOIN room_types t ON t.id=r.type_id WHERE w.user_id=? ORDER BY w.created_at DESC', [c.user.id]) });

// Đặt mua phải tick đồng ý điều khoản (kiểm tra cả ở server, không chỉ trên trình duyệt)
const agreed = (h) => (c) => {
  if (c.method === 'POST' && !c.form.get('agree')) {
    flash('Vui lòng đọc và đồng ý điều khoản, chính sách trước khi thanh toán.', 'error');
    return back('/me/bookings');
  }
  return h(c);
};

module.exports = (r) => {
  const get = (p, h) => r.get(p, loginRequired(h)), post = (p, h) => r.post(p, loginRequired(h)), both = (p, h) => r.both(p, loginRequired(h));
  get('/me', me);
  both('/me/profile', profile);
  post('/me/password', changePassword);
  const online = requireRoles('CUSTOMER', 'ADMIN');
  r.both('/book', online(agreed(book)));
  get('/me/bookings', myBookings);
  get('/me/bookings/:code', bookingDetail);
  post('/me/bookings/:code/cancel', cancelBooking);
  post('/me/bookings/:code/extend', agreed(extendBooking));
  post('/me/bookings/:code/reschedule', rescheduleBooking);
  post('/me/bookings/:code/review', review);
  post('/me/bookings/:code/order', agreed(orderFood));
  r.post('/combos/buy', online(agreed(buyCombo)));
  get('/me/combos', myCombos);
  get('/me/combos/:code', comboDetail);
  post('/me/combos/:code/cancel', cancelCombo);
  get('/me/membership', membership);
  post('/me/membership/redeem', redeem);
  get('/me/notifications', notifications);
  post('/me/notifications/read-all', readAll);
  get('/me/notifications/:id(\\d+)/go', notifGo);
  post('/wishlist/:id(\\d+)', toggleWish);
  get('/me/wishlist', wishlist);
};

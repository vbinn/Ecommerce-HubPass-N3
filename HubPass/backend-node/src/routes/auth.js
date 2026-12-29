'use strict';
/** Đăng ký, đăng nhập, xác minh email, đặt lại mật khẩu. */
const clock = require('../clock');
const config = require('../config');
const db = require('../db');
const { flash } = require('../context');
const { redirect, render } = require('../http');
const { checkPassword, hashPassword, loginRequired, sha256, token } = require('../security');
const audit = require('../services/audit');
const notify = require('../services/notify');
const { genCode } = require('../services/common');
const { back, safeNext } = require('./helpers');

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const VN_PHONE_RE = /^(?:0|\+84)(?:[35789]\d{8}|2\d{9})$/;
const COMMON_DOMAINS = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'yahoo.com.vn', 'icloud.com', 'live.com', 'proton.me', 'protonmail.com'];

// Sau tiền tố chung, thử bỏ, thêm, thay hoặc đảo hai ký tự liền kề.
function oneTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function validRegistrationEmail(email) {
  const [local, domain] = email.split('@');
  if (email.length > 254 || !EMAIL_RE.test(email) || local.length > 64 ||
      !/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) || /^\.|\.\.|\.$/.test(local) ||
      !/^[\p{L}\p{M}\p{N}.-]+$/u.test(domain)) return false;
  const ascii = require('node:url').domainToASCII(domain);
  return local.length + 1 + ascii.length <= 254 &&
    ascii.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) &&
    /\.(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(ascii);
}
const ipHits = new Map();                                   // chống dò mật khẩu theo IP (trong bộ nhớ)
function throttle(ip, limit = 20, seconds = 600) {
  const now = Date.now(), hits = (ipHits.get(ip) || []).filter((t) => now - t < seconds * 1000);
  hits.push(now);
  ipHits.set(ip, hits);
  return hits.length > limit;
}
function passwordError(pw) {
  if ([...pw].length < 8) return 'Mật khẩu cần ít nhất 8 ký tự.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Mật khẩu cần có cả chữ và số.';
  return null;
}
const newPasswordError = (f) => passwordError(f.get('password', '')) || (f.get('password', '') === f.get('password2', '') ? null : 'Mật khẩu nhập lại không khớp.');

// CSDL chỉ lưu mã băm của token, không lưu token gốc
function makeToken(userId, kind, minutes) {
  const raw = token();
  db.insert('auth_tokens', { user_id: userId, kind, token_hash: sha256(raw), expires_at: clock.toDb(clock.now().plus(minutes * clock.MIN)), created_at: clock.nowDb() });
  return raw;
}
const findToken = (raw, kind) => db.q1('SELECT * FROM auth_tokens WHERE token_hash=? AND kind=? AND used_at IS NULL AND expires_at>?', [sha256(raw), kind, clock.nowDb()]);
const spendToken = (t) => db.x('UPDATE auth_tokens SET used_at=? WHERE id=?', [clock.nowDb(), t.id]);

function sendVerification(u) {
  const raw = makeToken(u.id, 'VERIFY', 60 * 24);
  notify.sendEmail(u.email, 'Xác minh email HubPass',
    `Chào ${u.full_name},\n\nBấm vào liên kết để xác minh email (hiệu lực 24 giờ):\n${config.BASE_URL}/verify/${raw}\n`);
  if (config.SHOW_DEV_LINKS) {
    flash(`Chế độ phát triển: <a href="/verify/${raw}">bấm vào đây để xác minh email ngay</a> (đồng thời được ghi trong Admin → Hộp thư email).`, 'devlink');
  }
}

/** Phiên mới hoàn toàn khi đăng nhập/đăng ký: chống session fixation. */
function startSession(c, uid) { c.session.clear(); c.session.set('uid', uid); }

function profileFields(f) {
  const name = f.get('full_name', '').trim().normalize('NFC').replace(/\s+/gu, ' ');
  const phone = f.get('phone', '').replace(/\s/g, '');
  const validName = /^\p{L}[\p{L}\p{M}]*(?:[ '.’-]\p{L}[\p{L}\p{M}]*)*$/u.test(name) && /\p{L}.*\p{L}/u.test(name);
  const nameError = !name ? 'Vui lòng nhập họ tên.'
    : !validName ? 'Họ tên cần ít nhất hai chữ cái, không chứa số hoặc ký tự lạ.' : null;
  const phoneError = !phone ? 'Vui lòng nhập số điện thoại.'
    : !VN_PHONE_RE.test(phone) ? 'Số điện thoại Việt Nam không hợp lệ.' : null;
  return { name, phone, nameError, phoneError };
}

function register(c) {
  if (c.user) return redirect('/me');
  if (c.method === 'GET') return render('auth/register.html', { form: {} });
  const f = c.form, email = f.get('email', '').trim().toLowerCase();
  const { name, phone, nameError, phoneError } = profileFields(f);
  const [local, domain, extra] = email.split('@');
  const validEmail = validRegistrationEmail(email);
  const suggestion = domain && extra === undefined && !COMMON_DOMAINS.includes(domain)
    && COMMON_DOMAINS.find(d => oneTypo(domain, d) && validRegistrationEmail(local + '@' + d));
  const confirmed = f.get('confirm_email') === email;
  const emailError = suggestion && (!confirmed || !validEmail)
      ? `Có phải bạn muốn nhập ${local}@${suggestion}? ${validEmail ? 'Hãy sửa email hoặc xác nhận giữ nguyên.' : 'Vui lòng sửa tên miền không hợp lệ.'}`
    : !validEmail ? 'Địa chỉ email hoặc tên miền không hợp lệ.' : null;
  const err = nameError || emailError || phoneError || (!f.get('password', '').trim() ? 'Vui lòng nhập mật khẩu.'
    : !f.get('password2', '') ? 'Vui lòng nhập lại mật khẩu.'
    : newPasswordError(f) || (db.q1('SELECT 1 FROM users WHERE email=?', [email]) ? 'Email này đã được đăng ký.' : null));
  if (err) {
    flash(err, 'error');
    return render('auth/register.html', { form: f, confirmEmail: validEmail && suggestion ? email : null, confirmed }, 400);
  }
  const id = db.insert('users', { email, password_hash: hashPassword(f.get('password')), full_name: name, phone, role: 'CUSTOMER', email_verified: 0,
    member_code: genCode('HP', 6), created_at: clock.nowDb() });
  const user = db.q1('SELECT * FROM users WHERE id=?', [id]);
  startSession(c, id);
  audit.log('auth.register', 'user', id, { actor: user });
  sendVerification(user);
  flash('Đăng ký thành công. Chào mừng bạn đến với HubPass!', 'success');
  return redirect('/me');
}

function login(c) {
  if (c.user) return redirect('/me');
  if (c.method === 'GET') return render('auth/login.html');
  const email = c.form.get('email', '').trim();
  const fail = (msg, status) => { flash(msg, 'error'); return render('auth/login.html', { email }, status); };
  if (throttle(c.ip)) return fail('Quá nhiều lần thử. Vui lòng đợi vài phút rồi thử lại.', 429);
  const u = db.q1('SELECT * FROM users WHERE email=?', [email.toLowerCase()]);
  if (u?.locked_until && u.locked_until > clock.nowDb()) return fail('Tài khoản tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau ít phút.', 403);
  if (!u || !checkPassword(u.password_hash, c.form.get('password', ''))) {
    if (u) {
      const n = u.failed_logins + 1, lock = n >= 5 ? clock.toDb(clock.now().plus(5 * clock.MIN)) : null;
      db.x('UPDATE users SET failed_logins=?, locked_until=? WHERE id=?', [lock ? 0 : n, lock, u.id]);
      if (lock) audit.log('auth.temporary_lock', 'user', u.id, { after: { locked_until: lock } });
    }
    return fail('Email hoặc mật khẩu không đúng.', 401);    // không cho biết email có tồn tại hay không
  }
  if (u.status !== 'ACTIVE') return fail('Tài khoản đã bị khóa. Vui lòng liên hệ cơ sở.', 403);
  db.x('UPDATE users SET failed_logins=0, locked_until=NULL, last_login_at=? WHERE id=?', [clock.nowDb(), u.id]);
  startSession(c, u.id);
  if (c.form.get('remember')) c.session.set('remember', true);
  if (u.role !== 'CUSTOMER') audit.log('auth.login', 'user', u.id, { actor: u });
  flash(`Xin chào, ${u.full_name}!`, 'success');
  if (c.values.get('next')) return redirect(safeNext('/me'));
  return redirect({ ADMIN: '/admin', RECEPTION: '/staff', FNB_STAFF: '/staff/fnb' }[u.role] || '/me');
}

function logout(c) {
  c.session.clear();
  flash('Bạn đã đăng xuất.', 'info');
  return redirect('/');
}

function verify(c) {
  const t = findToken(c.params.token, 'VERIFY');
  if (t) {
    spendToken(t);
    db.x('UPDATE users SET email_verified=1 WHERE id=?', [t.user_id]);
    flash('Email đã được xác minh. Bạn có thể đặt phòng ngay.', 'success');
  } else flash('Liên kết xác minh không hợp lệ hoặc đã hết hạn.', 'error');
  return redirect(c.user ? '/me' : '/login');
}

function resend(c) {
  if (c.user.email_verified) flash('Email của bạn đã được xác minh.', 'info');
  else { sendVerification(c.user); flash('Đã gửi lại email xác minh.', 'success'); }
  return back('/me');
}

function forgot(c) {
  if (c.method === 'GET') return render('auth/forgot.html');
  const u = db.q1("SELECT * FROM users WHERE email=? AND status='ACTIVE'", [c.form.get('email', '').trim().toLowerCase()]);
  if (u) {
    const raw = makeToken(u.id, 'RESET', 60);
    notify.sendEmail(u.email, 'Đặt lại mật khẩu HubPass', `Bấm vào liên kết để đặt lại mật khẩu (hiệu lực 60 phút):\n${config.BASE_URL}/reset/${raw}\n`);
    if (config.SHOW_DEV_LINKS) flash(`Chế độ phát triển: <a href="/reset/${raw}">bấm vào đây để đặt lại mật khẩu</a>.`, 'devlink');
  }
  flash('Nếu email tồn tại trong hệ thống, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu.', 'success');
  return redirect('/login');
}

function reset(c) {
  const t = findToken(c.params.token, 'RESET');
  if (!t) {
    flash('Liên kết không hợp lệ hoặc đã hết hạn.', 'error');
    return redirect('/forgot');
  }
  if (c.method === 'GET') return render('auth/reset.html', { token: c.params.token });
  const err = newPasswordError(c.form);
  if (err) {
    flash(err, 'error');
    return render('auth/reset.html', { token: c.params.token }, 400);
  }
  spendToken(t);
  db.x('UPDATE users SET password_hash=?, failed_logins=0, locked_until=NULL WHERE id=?', [hashPassword(c.form.get('password')), t.user_id]);
  audit.log('auth.reset_password', 'user', t.user_id);
  flash('Đã đổi mật khẩu. Hãy đăng nhập.', 'success');
  return redirect('/login');
}

module.exports = (r) => {
  r.both('/register', register);
  r.both('/login', login);
  r.post('/logout', logout);
  r.get('/verify/:token', verify);
  r.post('/resend-verification', loginRequired(resend));
  r.both('/forgot', forgot);
  r.both('/reset/:token', reset);
};
Object.assign(module.exports, { EMAIL_RE, passwordError, newPasswordError, profileFields, ipHits });

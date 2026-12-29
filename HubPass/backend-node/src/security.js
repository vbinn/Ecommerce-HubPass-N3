'use strict';
/** Bảo mật: phiên đăng nhập (cookie ký HMAC), CSRF, mật khẩu, phân quyền, header an toàn. */
const crypto = require('node:crypto');
const config = require('./config');
const { cur, flash } = require('./context');
const { quote } = require('./py');
const { abort, redirect } = require('./http');

const COOKIE = 'hubpass_node_session';
const token = (n = 32) => crypto.randomBytes(n).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
/** So sánh không lộ thông tin qua thời gian phản hồi. */
function safeEqual(a, b) {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

// ---------- phiên ----------
const sign = (s) => crypto.createHmac('sha256', config.SECRET_KEY).update('session:' + s).digest('base64url');
class Session {
  constructor(header = '') {
    this.data = {}; this.modified = false; this.had = false;
    const raw = header.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    if (!raw) return;
    this.had = true;
    const i = raw.lastIndexOf('.');
    if (i < 0 || !safeEqual(raw.slice(i + 1), sign(raw.slice(0, i)))) return;
    try {
      const { d, e } = JSON.parse(Buffer.from(raw.slice(0, i), 'base64url').toString());
      if (e > Date.now()) this.data = d;
    } catch { /* cookie hỏng: coi như phiên mới */ }
  }
  get(k) { return this.data[k]; }
  set(k, v) { this.data[k] = v; this.modified = true; }
  del(k) { delete this.data[k]; this.modified = true; }
  clear() { this.data = {}; this.modified = true; }
  /** Giá trị header Set-Cookie, hoặc null nếu không cần gửi. */
  header() {
    const attrs = `; HttpOnly; Path=/; SameSite=Lax${config.COOKIE_SECURE ? '; Secure' : ''}`;
    if (!Object.keys(this.data).length) return this.had && this.modified ? `${COOKIE}=; Max-Age=0${attrs}` : null;
    if (!this.modified && !this.data.uid) return null;      // khách chưa đăng nhập: chỉ gửi khi có thay đổi
    // Có "lưu đăng nhập": giữ 30 ngày. Không tick: cookie mất khi đóng trình duyệt, server cho tối đa 1 ngày.
    const keep = !!this.data.remember, life = (keep ? config.REMEMBER_DAYS : 1) * 86400;
    const body = Buffer.from(JSON.stringify({ d: this.data, e: Date.now() + life * 1000 })).toString('base64url');
    return `${COOKIE}=${body}.${sign(body)}${this.data.uid && keep ? `; Max-Age=${life}` : ''}${attrs}`;
  }
}

// ---------- CSRF ----------
function csrfToken() {
  const s = cur().session;
  if (!s.get('csrf')) s.set('csrf', token());
  return s.get('csrf');
}
const CSRF_EXEMPT = new Set(['/webhooks/sepay', '/webhooks/sepay-ipn', '/api/iot/open']);   // xác thực bằng khóa riêng, không dùng cookie
function csrfProtect() {
  const c = cur();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.method) || CSRF_EXEMPT.has(c.path)) return;
  const sent = c.form.get('csrf_token') || c.headers['x-csrf-token'] || '';
  const expected = c.session.get('csrf') || '';
  if (!expected || !sent || !safeEqual(sent, expected)) abort(400, 'Phiên làm việc không hợp lệ (CSRF). Vui lòng tải lại trang và thử lại.');
}

// ---------- mật khẩu (cùng định dạng với bản Python nên tài khoản cũ đăng nhập được ở cả hai) ----------
function hashPassword(pw) {
  const abc = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const salt = Array.from({ length: 16 }, () => abc[crypto.randomInt(abc.length)]).join('');
  return `scrypt:32768:8:1$${salt}$${crypto.scryptSync(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 132 * 32768 * 8 }).toString('hex')}`;
}
function checkPassword(stored, pw) {
  const [method, salt, hex] = String(stored).split('$');
  if (!hex) return false;
  const [kind, a, b, c] = method.split(':');
  let got;
  if (kind === 'scrypt') got = crypto.scryptSync(pw, salt, 64, { N: +a, r: +b, p: +c, maxmem: 132 * a * b * c });
  else if (kind === 'pbkdf2') got = crypto.pbkdf2Sync(pw, salt, +b, hex.length / 2, a);
  else return false;
  return safeEqual(got.toString('hex'), hex);
}

// ---------- phân quyền ----------
const STAFF_ROLES = ['RECEPTION', 'FNB_STAFF', 'ADMIN'];
/** Bọc một hàm xử lý: bắt buộc đăng nhập; nếu có danh sách vai trò thì chỉ các vai trò đó được vào. */
const requireRoles = (...roles) => (fn) => (c) => {
  if (!c.user) {
    flash('Vui lòng đăng nhập để tiếp tục.', 'warn');
    return redirect('/login' + (c.method === 'GET' ? `?next=${quote(`${c.path}?${c.query}`).replace(/%2F/g, '/')}` : ''));
  }
  if (roles.length && !roles.includes(c.user.role)) abort(403);
  return fn(c);
};
const loginRequired = requireRoles();

const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; "
    + "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://qr.sepay.vn; "
    + "frame-src https://www.openstreetmap.org; connect-src 'self'; base-uri 'self'; form-action 'self' https://pay-sandbox.sepay.vn",
};

module.exports = { COOKIE, token, sha256, safeEqual, Session, csrfToken, csrfProtect, hashPassword, checkPassword, STAFF_ROLES, requireRoles, loginRequired, HEADERS };

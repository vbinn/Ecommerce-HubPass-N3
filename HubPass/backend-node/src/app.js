'use strict';
/** Tạo ứng dụng Express: nhận yêu cầu → nạp phiên, người dùng → kiểm tra CSRF → gọi hàm xử lý → gửi kết quả. */
const path = require('node:path');
const express = require('express');
const clock = require('./clock');
const config = require('./config');
const db = require('./db');
const seed = require('./seed');
const { Args, run } = require('./context');
const { HttpError, json, render } = require('./http');
const { csrfProtect, HEADERS, Session } = require('./security');
const { ValueError } = require('./py');
const jobs = require('./services/jobs');
const settings = require('./services/settings');

const ERRORS = {
  403: ['Bạn không có quyền truy cập', 'Tài khoản của bạn không được phép thực hiện thao tác này.'],
  404: ['Không tìm thấy trang', 'Đường dẫn không tồn tại hoặc đã bị xóa.'],
  413: ['Dữ liệu quá lớn', 'Dữ liệu gửi lên vượt quá giới hạn cho phép.'],
  500: ['Có lỗi xảy ra', 'Hệ thống gặp sự cố. Vui lòng thử lại sau.'],
};
function errorResult(e) {
  let status = e.status ?? 500;
  if (e instanceof ValueError) status = 400;
  if (status >= 500) console.error(e);
  const [title, msg] = ERRORS[status] ?? ['Yêu cầu không hợp lệ', (e instanceof HttpError && e.message) || 'Dữ liệu gửi lên không đúng định dạng.'];
  return render('error.html', { code: status, title, msg }, status);
}

function makeContext(req) {
  const u = req.originalUrl, i = u.indexOf('?'), query = i < 0 ? '' : u.slice(i + 1), body = typeof req.body === 'string' ? req.body : '';
  const form = new Args(req.is('application/x-www-form-urlencoded') ? body : ''), args = new Args(query);
  let data = null;
  if (req.is('json')) try { data = JSON.parse(body); } catch { /* JSON hỏng: để null */ }
  return { method: req.method === 'HEAD' ? 'GET' : req.method, path: req.path, query, args, form, json: data, headers: req.headers, params: {},
    values: { get: (k, d = null) => args.get(k) ?? form.get(k) ?? d }, ip: req.ip?.replace(/^::ffff:/, ''), session: new Session(req.headers.cookie), user: null };
}

function send(res, ctx, out) {
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  const cookie = ctx?.session.header();
  if (cookie) res.append('Set-Cookie', cookie);
  res.setHeader('Vary', 'Cookie');
  if (out.location) return res.redirect(out.status, out.location);
  res.status(out.status).setHeader('Content-Type', out.type);
  return res.end(out.body);
}

/** Bọc hàm xử lý (đồng bộ) thành handler của Express. */
const handler = (fn) => (req, res) => {
  const ctx = req.hub;
  ctx.params = req.params;
  send(res, ctx, run(ctx, () => { try { return fn(ctx); } catch (e) { return errorResult(e); } }));
};

function createApp(overrides = {}) {
  Object.assign(config, overrides);
  db.open();
  settings.seedDefaults();
  if (config.AUTO_SEED) seed.run();

  const app = express();
  app.disable('x-powered-by');
  app.set('strict routing', true);
  app.set('case sensitive routing', true);
  app.use((req, res, next) => { res.set(HEADERS); next(); });
  app.use('/static', express.static(path.join(config.APP, 'static'), { fallthrough: true, index: false }));
  app.use(express.text({ type: ['application/x-www-form-urlencoded', 'json', 'application/*+json'], limit: '1mb' }));

  // Nạp phiên + người dùng, rồi chặn yêu cầu thiếu/sai CSRF
  app.use((req, res, next) => {
    const ctx = (req.hub = makeContext(req));
    const uid = ctx.session.get('uid');
    if (uid) {
      const u = db.q1('SELECT * FROM users WHERE id=?', [uid]);
      if (u?.status === 'ACTIVE') ctx.user = u;
      else ctx.session.del('uid');
    }
    const err = run(ctx, () => { try { csrfProtect(); return null; } catch (e) { return errorResult(e); } });
    return err ? send(res, ctx, err) : next();
  });

  const r = {
    get: (p, fn) => app.get(p, handler(fn)),
    post: (p, fn) => app.post(p, handler(fn)),
    both: (p, fn) => { r.get(p, fn); r.post(p, fn); },
  };
  for (const name of ['public', 'auth', 'customer', 'pay', 'staff', 'admin', 'api']) require(`./routes/${name}`)(r);
  r.get('/healthz', () => { db.q1('SELECT 1'); return json({ status: 'ok', time: clock.nowDb() }); });

  app.use(handler(() => { throw new HttpError(404); }));
  // Lỗi xảy ra trước khi tới hàm xử lý (thân yêu cầu quá lớn, URL hỏng...)
  app.use((e, req, res, _next) => { const ctx = (req.hub ??= makeContext({ ...req, originalUrl: '/', path: '/', method: 'GET', headers: req.headers, is: () => false })); send(res, ctx, run(ctx, () => errorResult(e))); });

  if (config.BACKGROUND_JOBS && !config.TESTING) jobs.startBackground();
  return app;
}
module.exports = { createApp };

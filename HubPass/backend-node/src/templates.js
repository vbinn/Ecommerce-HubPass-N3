'use strict';
/**
 * Hiển thị NGUYÊN các template Jinja2 trong hubpass/templates bằng Nunjucks.
 * Nunjucks gần giống Jinja2 nhưng khác vài chỗ (danh sách rỗng là đúng/sai, tuple, "%d" % x, .get/.items/.split...);
 * phần đầu file này bù các khác biệt đó để không phải sửa template nào.
 */
const fs = require('node:fs');
const path = require('node:path');
const nunjucks = require('nunjucks');
const config = require('./config');
const clock = require('./clock');
const db = require('./db');
const { cur, user, takeFlashes, Args } = require('./context');
const { PyFloat, asFloat, round, round1, urlencode, ValueError } = require('./py');
const { csrfToken } = require('./security');

nunjucks.installJinjaCompat();                              // cắt chuỗi/mảng [a:b], True/False/None
const { runtime, lib } = nunjucks;
const Compiler = nunjucks.compiler.Compiler;

// ---------- cách đánh giá biểu thức theo Python ----------
const isPlain = (o) => o !== null && typeof o === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(o));
function truthy(v) {
  if (v instanceof Number) return v.valueOf() !== 0;
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof runtime.SafeString) return v.length > 0;
  if (v instanceof Args) return v.items().length > 0;
  if (isPlain(v)) return Object.keys(v).length > 0;
  return !!v;
}
const prim = (v) => (v instanceof Number || v instanceof runtime.SafeString ? v.valueOf() : v);
function pyEq(a, b) {
  a = prim(a); b = prim(b);
  if (a === undefined || b === undefined) return a === b;
  if (typeof a === 'boolean' && typeof b === 'number') a = +a;
  if (typeof b === 'boolean' && typeof a === 'number') b = +b;
  return a === b;
}
Object.assign(runtime, {
  truthy, pyEq,
  pyAnd: (a, fb) => (truthy(a) ? fb() : a),
  pyOr: (a, fb) => (truthy(a) ? a : fb()),
  pyMod: (a, b) => {
    if (typeof a !== 'string') return a % b;
    const v = Array.isArray(b) ? [...b] : [b];
    return a.replace(/%(d|s|%)/g, (_, k) => (k === '%' ? '%' : k === 'd' ? Math.trunc(v.shift()) : pyStr(v.shift())));
  },
});
const P = Compiler.prototype;
const cond = (self, node, frame) => { self._emit('runtime.truthy('); self.compile(node, frame); self._emit(')'); };
P.compileIf = function compileIf(node, frame) {
  this._emit('if('); cond(this, node.cond, frame); this._emitLine(') {');
  this._withScopedSyntax(() => this.compile(node.body, frame));
  if (node.else_) { this._emitLine('}\nelse {'); this._withScopedSyntax(() => this.compile(node.else_, frame)); }
  this._emitLine('}');
};
P.compileInlineIf = function compileInlineIf(node, frame) {
  this._emit('('); cond(this, node.cond, frame); this._emit('?');
  this.compile(node.body, frame); this._emit(':');
  if (node.else_) this.compile(node.else_, frame); else this._emit('undefined');
  this._emit(')');
};
const lazy = (name) => function compileLazy(node, frame) {
  this._emit(`runtime.${name}(`); this.compile(node.left, frame); this._emit(',() => (');
  this.compile(node.right, frame); this._emit('))');
};
P.compileAnd = lazy('pyAnd');
P.compileOr = lazy('pyOr');
P.compileNot = function compileNot(node, frame) { this._emit('!'); cond(this, node.target, frame); };
P.compileMod = function compileMod(node, frame) {
  this._emit('runtime.pyMod('); this.compile(node.left, frame); this._emit(','); this.compile(node.right, frame); this._emit(')');
};
const plainCompare = P.compileCompare;
P.compileCompare = function compileCompare(node, frame) {
  const [op] = node.ops;
  if (node.ops.length > 1 || !['==', '!='].includes(op.type)) return plainCompare.call(this, node, frame);
  this._emit(op.type === '!=' ? '!runtime.pyEq(' : 'runtime.pyEq(');
  this.compile(node.expr, frame); this._emit(','); this.compile(op.expr, frame); this._emit(')');
};
P.compileGroup = function compileGroup(node, frame) {      // (a, b) là tuple → mảng; (a) là ngoặc thường
  const [a, b] = node.children.length > 1 ? ['[', ']'] : ['(', ')'];
  this._compileAggregate(node, frame, a, b);
};
P.compileDict = function compileDict(node, frame) { this._compileAggregate(node, frame, '({', '})'); };

// ---------- in giá trị và thoát ký tự HTML giống Jinja2/MarkupSafe ----------
function pyStr(v) {
  if (v === undefined) return '';
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  return v.toString();
}
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&#34;', "'": '&#39;' };
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
lib.escape = escape;
runtime.suppressValue = (v, auto) => (v instanceof runtime.SafeString ? v : auto ? escape(pyStr(v)) : pyStr(v));
const safe = (s) => new runtime.SafeString(s);

// ---------- phương thức kiểu Python ----------
const STR = {
  split: (s) => (sep) => (sep === undefined ? s.trim().split(/\s+/).filter(Boolean) : s.split(sep)),
  replace: (s) => (a, b) => s.replaceAll(a, () => b),
  startswith: (s) => (p) => s.startsWith(p),
  endswith: (s) => (p) => s.endsWith(p),
  upper: (s) => () => s.toUpperCase(),
  lower: (s) => () => s.toLowerCase(),
  strip: (s) => () => s.trim(),
  title: (s) => () => s.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
};
const DICT = {
  get: (o) => (k, d = null) => (Object.hasOwn(o, k) ? o[k] : d),
  items: (o) => () => Object.entries(o),
  keys: (o) => () => Object.keys(o),
  values: (o) => () => Object.values(o),
};
runtime.memberLookup = function memberLookup(obj, key, ...slice) {
  if (slice.length) return obj?.slice?.(key ?? 0, slice[0] ?? undefined);       // [a:b]
  if (obj === undefined || obj === null) return undefined;
  if (obj instanceof runtime.SafeString) obj = obj.toString();
  if (typeof obj === 'string') {
    if (Object.hasOwn(STR, key)) return STR[key](obj);
    return typeof key === 'number' ? obj.at(key) : undefined;
  }
  if (typeof obj === 'number') return key === 'total_seconds' ? () => asFloat(obj / 1000) : undefined;   // hiệu hai mốc thời gian
  if (Array.isArray(obj)) return Number.isInteger(+key) ? obj.at(+key) : undefined;
  if (isPlain(obj)) {
    if (Object.hasOwn(obj, key)) return obj[key];
    return Object.hasOwn(DICT, key) ? DICT[key](obj) : undefined;
  }
  const v = obj[key];
  return typeof v === 'function' ? v.bind(obj) : v;
};

// ---------- môi trường ----------
const Loader = nunjucks.Loader.extend({
  init(root) { this.root = root; },
  getSource(name) {
    const full = path.resolve(this.root, name);
    if (!full.startsWith(this.root + path.sep) || !fs.existsSync(full)) return null;
    const src = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n').replace(/\n$/, '')
      .replace(/\(\s*('[^']*')\s*,\s*\)/g, '[$1]');         // tuple một phần tử ('A',) – chỉ đổi trong bộ nhớ
    return { src, path: full, noCache: false };
  },
});
const env = new nunjucks.Environment(new Loader(path.join(config.APP, 'templates')), { autoescape: true });

function accessTime(value) {
  if (!value) return null;
  try {
    return clock.fromDb(value);
  } catch (error) {
    if (error instanceof ValueError) return null;
    throw error;
  }
}

function accessDuration(booking) {
  const start = accessTime(booking.checkin_at);
  const end = booking.status === 'IN_USE' ? clock.now() : accessTime(booking.checkout_at);
  if (!start || !end || end < start) return null;
  const minutes = Math.floor((end - start) / clock.MIN);
  return Math.floor(minutes / 60) + ' giờ ' + String(minutes % 60).padStart(2, '0') + ' phút';
}

const filters = {
  access_duration: accessDuration,
  access_dt: value => accessTime(value) ? clock.fmtDt(value) : '—',
  vnd: clock.vnd, dt: clock.fmtDt, tm: clock.fmtTime, dd: clock.fmtDate, dlong: clock.fmtDayLong, dmy: clock.fmtDayStr,
  amen: (s) => (s || '').split(',').map((a) => a.trim()).filter(Boolean),
  string: (v) => (v instanceof runtime.SafeString ? v : pyStr(v)),
  int: (v, d = 0) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : d; },
  float: (v, d = 0) => { const n = Number(v); return asFloat(Number.isFinite(n) ? n : d); },
  round: (v, prec = 0, how = 'common') => {
    if (how === 'floor') return asFloat(Math.floor(v * 10 ** prec) / 10 ** prec);
    return prec === 1 ? round1(v) : asFloat(round(v * 10 ** prec) / 10 ** prec);
  },
  urlencode: (v) => (typeof v === 'string' ? encodeURIComponent(v).replace(/%2F/g, '/') : urlencode(v)),
};
for (const [k, f] of Object.entries(filters)) env.addFilter(k, f);

const globals = {
  csrf_token: csrfToken,
  clock: { to_db: clock.toDb },
  url_for: (_, kw) => `/static/${kw.filename}`,
  get_flashed_messages: () => takeFlashes(),
  dict: (base, kw) => {
    const { __keywords, ...o } = kw || {};
    return { ...(base instanceof Args ? base.to_dict() : base), ...o };
  },
};
for (const [k, f] of Object.entries(globals)) env.addGlobal(k, f);

const BIZ = ['business_name', 'address', 'phone', 'contact_email', 'open_time', 'close_time'];
function render(name, vars = {}) {
  const c = cur(), u = user();
  const settings = require('./services/settings');
  env.addGlobal('request', { path: c.path, args: c.args, values: c.values, form: c.form });
  return env.render(name, {
    me: u,
    unread: u ? db.val('SELECT COUNT(*) FROM notifications WHERE user_id=? AND read_at IS NULL', [u.id], 0) : 0,
    biz: Object.fromEntries(BIZ.map((k) => [k, settings.get(k)])),
    dev_mode: config.DEV_SIMULATOR,
    seat_codes: (id) => require('./services/seats').of(id).join(', '),
    nav_types: db.q('SELECT id, name FROM room_types ORDER BY capacity'),
    ...vars,
  });
}
module.exports = { render, safe, escape, pyStr, env, PyFloat };

'use strict';
/** Ngữ cảnh của yêu cầu đang xử lý (tương đương "g", "request", "session" của Flask).
 *  An toàn vì mọi hàm xử lý chạy đồng bộ: xong yêu cầu này mới tới yêu cầu khác. */
const { urlencode } = require('./py');

/** Dữ liệu query/form: giữ thứ tự, cho phép trùng tên; .get(k) trả null khi thiếu. */
class Args {
  constructor(src = '') { this.p = new URLSearchParams(src); }
  get(k, def = null) { return this.p.get(k) ?? def; }
  has(k) { return this.p.has(k); }
  getlist(k) { return this.p.getAll(k); }
  items() { return Object.entries(this.to_dict()); }
  to_dict() { const o = {}; for (const [k, v] of this.p) if (!(k in o)) o[k] = v; return o; }
}

const state = { cur: null };
const cur = () => state.cur;
const user = () => state.cur?.user ?? null;

function run(ctx, fn) {
  const prev = state.cur;
  state.cur = ctx;
  try { return fn(); } finally { state.cur = prev; }
}

function flash(msg, cat = 'message') {
  const s = cur().session;
  s.data.flashes = [...(s.data.flashes || []), [cat, String(msg)]];
  s.modified = true;
}
function takeFlashes() {
  const c = cur();
  if (!c.flashes) {
    c.flashes = c.session.data.flashes || [];
    if (c.session.data.flashes) { delete c.session.data.flashes; c.session.modified = true; }
  }
  return c.flashes;
}

module.exports = { Args, cur, user, run, flash, takeFlashes, urlencode };

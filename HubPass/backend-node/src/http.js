'use strict';
/** Kết quả trả về của hàm xử lý: render(...), redirect(...), json(...), file(...). Dừng sớm bằng abort(404). */
class HttpError extends Error {
  constructor(status, msg = '') { super(msg); this.status = status; }
}
const abort = (status, msg) => { throw new HttpError(status, msg); };
const redirect = (url) => ({ status: 302, location: url });
const json = (obj, status = 200) => ({ status, body: JSON.stringify(obj), type: 'application/json' });
const render = (name, vars = {}, status = 200) => ({ status, body: require('./templates').render(name, vars), type: 'text/html; charset=utf-8' });
const file = (body, type, filename) => ({ status: 200, body, type, headers: { 'Content-Disposition': `attachment; filename=${filename}` } });

module.exports = { HttpError, abort, redirect, json, render, file };

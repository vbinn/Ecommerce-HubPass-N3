'use strict';
/** Vài hàm giữ đúng cách tính/hiển thị của bản Python (làm tròn, số thực, JSON, URL) để hai backend cho cùng kết quả. */

/** Số thực có giá trị nguyên: Python in ra "1.0", JavaScript in ra "1". Lớp này giữ cách in của Python. */
class PyFloat extends Number {
  toString() { const v = this.valueOf(); return Number.isInteger(v) ? v.toFixed(1) : String(v); }
}
class ValueError extends Error {}

const asFloat = (v) => (Number.isInteger(+v) ? new PyFloat(+v) : +v);

/** Làm tròn "về số chẵn" khi đúng .5, giống round() của Python (quan trọng khi tính tiền). */
function round(x) {
  const f = Math.floor(x), d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

/** Chuỗi 1 chữ số thập phân, như f"{x:.1f}". */
function fixed1(x) {
  x = +x;
  const q = x * 4;
  if (Number.isInteger(q) && q % 2 !== 0) return (round(x * 10) / 10).toFixed(1);
  return x.toFixed(1);
}
const round1 = (x) => asFloat(Number(fixed1(x)));

/** int("12") của Python: chỉ nhận số nguyên; sai định dạng thì ném ValueError. */
function toInt(s) {
  if (typeof s === 'number') return Math.trunc(s);
  const t = String(s ?? '').trim();
  const n = Number(t);
  if (!/^[+-]?\d+$/.test(t) || !Number.isSafeInteger(n)) throw new ValueError(`Không phải số nguyên: ${t}`);
  return n;
}
function toFloat(s) {
  const t = String(s ?? '').trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) throw new ValueError(`Không phải số: ${t}`);
  return Number(t);
}

/** json.dumps(obj, ensure_ascii=False): có khoảng trắng sau dấu phẩy và hai chấm. */
function dumps(o) {
  if (o === null || o === undefined) return 'null';
  if (o instanceof Number || typeof o === 'number') return o.toString();
  if (typeof o === 'boolean') return String(o);
  if (Array.isArray(o)) return `[${o.map(dumps).join(', ')}]`;
  if (typeof o === 'object') return `{${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${dumps(v)}`).join(', ')}}`;
  return JSON.stringify(String(o));
}
function loads(s, def = null) {
  try { return s ? JSON.parse(s) : def; } catch { return def; }
}

const quote = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const quotePlus = (s) => quote(s).replace(/%20/g, '+');
const urlencode = (obj) => (Array.isArray(obj) ? obj : Object.entries(obj)).map(([k, v]) => `${quotePlus(k)}=${quotePlus(v)}`).join('&');

/** Cắt n ký tự đầu (không cắt đôi emoji). */
const cut = (s, n) => [...String(s ?? '')].slice(0, n).join('');

module.exports = { PyFloat, ValueError, asFloat, round, fixed1, round1, toInt, toFloat, dumps, loads, quote, quotePlus, urlencode, cut };

'use strict';
/** Thời gian: lưu UTC (chuỗi 'YYYY-MM-DD HH:MM:SS'), hiển thị giờ Việt Nam (UTC+7, không có giờ mùa hè). */
const { ValueError, round } = require('./py');

const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const WEEKDAYS = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
const p2 = (n) => String(n).padStart(2, '0');

/** Mốc thời gian không kèm múi giờ (như datetime của Python). So sánh bằng < >, trừ nhau ra mili giây. */
class Dt {
  constructor(ms) { this.ms = ms; this.d = new Date(ms); }
  valueOf() { return this.ms; }
  plus(ms) { return new Dt(this.ms + ms); }
  minus(ms) { return new Dt(this.ms - ms); }
  get hour() { return this.d.getUTCHours(); }
  get minute() { return this.d.getUTCMinutes(); }
  weekday() { return (this.d.getUTCDay() + 6) % 7; }        // 0 = Thứ hai
  startOfDay() { return new Dt(Math.floor(this.ms / DAY) * DAY); }
  strftime(f) {
    const d = this.d;
    const m = { Y: String(d.getUTCFullYear()).padStart(4, '0'), m: p2(d.getUTCMonth() + 1), d: p2(d.getUTCDate()), H: p2(d.getUTCHours()), M: p2(d.getUTCMinutes()), S: p2(d.getUTCSeconds()) };
    return f.replace(/%([YmdHMS])/g, (_, k) => m[k]);
  }
}

let offset = 0;                                             // dịch chuyển đồng hồ khi kiểm thử
const now = () => new Dt(Math.floor((Date.now() + offset) / 1000) * 1000);
const setOffset = (ms) => { offset = ms; };

function make(y, mo, d, h = 0, mi = 0, s = 0) {
  const x = new Date(0);
  x.setUTCFullYear(y, mo - 1, d);
  x.setUTCHours(h, mi, s, 0);
  if (x.getUTCMonth() !== mo - 1 || x.getUTCDate() !== d || h > 23 || mi > 59 || s > 59 || y < 1) throw new ValueError('Ngày giờ không hợp lệ');
  return new Dt(x.getTime());
}
const toDb = (dt) => dt.strftime('%Y-%m-%d %H:%M:%S');
function fromDb(s) {
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(s);
  if (!m) throw new ValueError(`Thời điểm không hợp lệ: ${s}`);
  return make(...m.slice(1).map(Number));
}
function parseDay(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s || '');
  if (!m) throw new ValueError('Ngày không hợp lệ');
  return make(...m.slice(1).map(Number));
}
const nowDb = () => toDb(now());
const toLocal = (dt) => dt.plus(7 * HOUR);
const localToUtc = (dt) => dt.minus(7 * HOUR);
const localNow = () => toLocal(now());
const localToday = () => localNow().strftime('%Y-%m-%d');
/** ('2026-12-20', '09:30') giờ Việt Nam → UTC */
function parseLocal(dateS, timeS) {
  const t = /^(\d{1,2}):(\d{1,2})$/.exec(timeS || '');
  if (!t) throw new ValueError('Giờ không hợp lệ');
  if (+t[1] > 23 || +t[2] > 59) throw new ValueError('Giờ không hợp lệ');
  return localToUtc(parseDay(dateS).plus(+t[1] * HOUR + +t[2] * MIN));
}

const loc = (s) => toLocal(typeof s === 'string' ? fromDb(s) : s);
const fmtDt = (s) => (s ? loc(s).strftime('%H:%M %d/%m/%Y') : '');
const fmtTime = (s) => (s ? loc(s).strftime('%H:%M') : '');
const fmtDate = (s) => (s ? loc(s).strftime('%d/%m/%Y') : '');
const fmtDayStr = (s) => (s || '').split('-').reverse().join('/');
const fmtDayLong = (s) => { const d = loc(s); return `${WEEKDAYS[d.weekday()]}, ${d.strftime('%d/%m/%Y')}`; };
const localDateStr = (s) => loc(s).strftime('%Y-%m-%d');

function vnd(n) {
  let v = Number(n || 0);
  v = Number.isFinite(v) ? round(v) : 0;
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ';
}

module.exports = { MIN, HOUR, DAY, Dt, now, setOffset, toDb, fromDb, parseDay, nowDb, toLocal, localToUtc, localNow, localToday, parseLocal,
  fmtDt, fmtTime, fmtDate, fmtDayStr, fmtDayLong, localDateStr, vnd };

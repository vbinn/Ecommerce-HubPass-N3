'use strict';
/** Khởi động ứng dụng thật trên CSDL tạm và cổng ngẫu nhiên; Client giả lập trình duyệt (cookie + CSRF). */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const clock = require('../src/clock');
const config = require('../src/config');
const db = require('../src/db');
const { ipHits } = require('../src/routes/auth');

const PW = 'HubPass@123', TPL = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hubpass-test-')), 'seed.db');
let base = '', n = 0;

/** CSDL mới cho mỗi ca kiểm thử (chép từ bản mẫu cho nhanh). Đồng hồ đặt lúc 9 giờ sáng ngày làm việc. */
function freshDb() {
  clock.setOffset(0);
  ipHits.clear();
  if (!fs.existsSync(TPL)) {
    require('../src/app').createApp({ DATABASE: `${TPL}.new`, TESTING: true, SEPAY_API_KEY: 'testkey', SEPAY_BANK: 'MB', SEPAY_ACCOUNT: '0123456789', SEPAY_VA: '', SHOW_DEV_LINKS: false, DEV_SIMULATOR: true, REQUIRE_EMAIL_VERIFICATION: true });
    db.backupTo(TPL);
  }
  const file = path.join(path.dirname(TPL), `t${++n}.db`);
  fs.copyFileSync(TPL, file);
  config.DATABASE = file;
  db.open();
  const day = clock.localNow().startOfDay();
  goTo(clock.localToUtc(day.plus(9 * clock.HOUR)));
}
const goTo = (dt) => clock.setOffset(dt - Date.now() + 100);
const day = (n = 2) => clock.localNow().plus(n * clock.DAY).strftime('%Y-%m-%d');
/** Ngày trong tuần (không phải cuối tuần) để giá không bị nhân hệ số */
const weekday = () => { let k = 2; while (clock.localNow().plus(k * clock.DAY).weekday() > 4) k++; return day(k); };

async function start() {
  freshDb();
  const app = require('../src/app').createApp({});
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  return () => { server.closeAllConnections(); server.close(); db.close(); fs.rmSync(path.dirname(TPL), { recursive: true, force: true }); };
}

class Client {
  constructor() { this.cookie = ''; }
  static async as(name, pw = PW) { const c = new Client(); await c.login(name, pw); return c; }
  async req(method, url, { body, headers = {} } = {}) {
    const res = await fetch(base + url, { method, body, redirect: 'manual', headers: { cookie: this.cookie, ...headers } });
    const set = res.headers.getSetCookie()[0];
    if (set) this.cookie = set.split(';')[0];
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, headers: res.headers, location: res.headers.get('location'), buf, text: buf.toString(), json: () => JSON.parse(buf.toString()) };
  }
  get(url, params) { return this.req('GET', params ? `${url}?${new URLSearchParams(params)}` : url); }
  async csrf() { return /csrf-token" content="([^"]+)/.exec((await this.get('/location')).text)[1]; }
  async post(url, data = {}) { return this.req('POST', url, { body: new URLSearchParams({ csrf_token: await this.csrf(), ...data }) }); }
  login(name, pw = PW) { return this.post('/login', { email: name.includes('@') ? name : `${name}@hubpass.local`, password: pw }); }
  webhook(payload, key = 'testkey') { return this.req('POST', '/webhooks/sepay', { body: JSON.stringify({ accountNumber: config.SEPAY_ACCOUNT, ...payload }), headers: { 'content-type': 'application/json', authorization: `Apikey ${key}` } }); }
}
const room = (name = 'Phòng nhóm 6-1') => db.q1('SELECT * FROM rooms WHERE name=?', [name]);
const form = (x = {}) => ({ agree: '1', room: room().id, date: weekday(), start: '10:00', hours: '2', people: '3', ...x });
/** Khách đặt phòng và trả tiền xong; trả về đơn. */
async function paidBooking(c, x) {
  const r = await c.post('/book', form(x)), code = r.location?.split('/').at(-1);
  await c.post(`/pay/${code}/simulate`, { mode: 'exact' });
  return db.q1('SELECT b.* FROM bookings b JOIN payments p ON p.ref_id=b.id AND p.ref_type=\'booking\' WHERE p.code=?', [code]);
}
module.exports = { PW, start, freshDb, goTo, day, weekday, Client, room, form, paidBooking };

'use strict';
const { after, before, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const clock = require('../src/clock');
const config = require('../src/config');
const db = require('../src/db');
const settings = require('../src/services/settings');
const py = require('../src/py');
const qr = require('../src/qr');
const { hashPassword, checkPassword } = require('../src/security');
const { Client, day, form, freshDb, goTo, paidBooking, room, start, weekday } = require('./helper');

let stop;
before(async () => { stop = await start(); });
after(() => stop());
beforeEach(freshDb);
const booking = (id) => db.q1('SELECT * FROM bookings WHERE id=?', [id]);

describe('SePay Payment Gateway Sandbox', () => {
  let c, url, p, body;
  const send = (data = body, key = 'mock-ipn') => c.req('POST', '/webhooks/sepay-ipn', {
    headers: { 'content-type': 'application/json', ...(key ? { 'x-secret-key': key } : {}) },
    body: JSON.stringify(data),
  });
  const read = () => db.q1('SELECT * FROM payments WHERE id=?', [p.id]);
  beforeEach(async () => {
    Object.assign(config, { SEPAY_PG_ENV: 'sandbox', SEPAY_MERCHANT_ID: 'mock-shop',
      SEPAY_SECRET_KEY: 'mock-signing', SEPAY_IPN_SECRET_KEY: 'mock-ipn' });
    c = await Client.as('khach');
    url = (await c.post('/book', form())).location;
    p = db.q1('SELECT * FROM payments WHERE code=?', [url.split('/').at(-1)]);
    body = { timestamp: Math.floor(Date.now() / 1000), customer: {}, notification_type: 'ORDER_PAID',
      order: { order_status: 'CAPTURED', order_currency: 'VND', order_invoice_number: p.code, order_amount: p.amount + '.00' },
      transaction: { transaction_id: 'tx01', transaction_status: 'APPROVED', transaction_type: 'PAYMENT',
        transaction_currency: 'VND', transaction_amount: String(p.amount), payment_method: 'BANK_TRANSFER' } };
  });
  after(() => Object.assign(config, { SEPAY_MERCHANT_ID: '', SEPAY_SECRET_KEY: '', SEPAY_IPN_SECRET_KEY: '' }));

  it('ký đúng dữ liệu DB cho chủ đơn, redirect không xác nhận tiền', async () => {
    const page = await c.get(url, { amount: 1, code: 'fake' });
    assert.ok(page.text.includes('https://pay-sandbox.sepay.vn/v1/checkout/init'));
    assert.ok(page.text.includes(`name="order_invoice_number" value="${p.code}"`));
    assert.ok(page.text.includes(`name="order_amount" value="${p.amount}"`));
    assert.match(page.text, /name="signature" value="[^"]+"/);
    assert.doesNotMatch(page.text, /mock-signing|mock-ipn/);
    assert.equal(read().status, 'PENDING');
    const other = await Client.as('khach2');
    assert.equal((await other.get(url)).status, 404);
    assert.equal((await other.post(url + '/simulate')).status, 404);
    assert.doesNotMatch((await (await Client.as('letan')).get(url)).text, /pay-sandbox/);
    config.SEPAY_SECRET_KEY = '';
    assert.doesNotMatch((await c.get(url)).text, /pay-sandbox/);
  });
  const qr = html => new URL(html.match(/id="co-qr" src="([^"]+)"/)[1].replaceAll('&amp;', '&'));
  it('VietQR và Checkout dùng chung hạn, mã và số dư sau chuyển thiếu', async () => {
    const first = await c.get(url);
    assert.match(first.headers.get('cache-control'), /no-store/);
    assert.match(first.text, /value="vietqr" checked/);
    const image = qr(first.text);
    assert.equal(image.origin, 'https://qr.sepay.vn');
    assert.deepEqual(Object.fromEntries(image.searchParams), { bank: config.SEPAY_BANK, acc: config.SEPAY_ACCOUNT,
      amount: String(p.amount), des: p.code, template: 'compact' });
    await c.webhook({ id: 301, transferType: 'in', transferAmount: p.amount - 10000, code: p.code });
    const next = await c.get(url);
    assert.equal(qr(next.text).searchParams.get('amount'), '10000');
    assert.match(next.text, /name="order_amount" value="10000"/);
    assert.equal(read().expires_at, p.expires_at);
    assert.equal(db.val('SELECT COUNT(*) FROM payments WHERE ref_id=? AND ref_type=?', [p.ref_id, p.ref_type]), 1);
  });
  it('thiếu cấu hình chuyển sang phương thức còn lại, không hiện QR giả', async () => {
    const account = config.SEPAY_ACCOUNT;
    try {
      config.SEPAY_ACCOUNT = '';
      const page = await c.get(url);
      assert.match(page.text, /value="gateway" checked/);
      assert.doesNotMatch(page.text, /id="co-qr"|data-clip=/);
      config.SEPAY_SECRET_KEY = '';
      const unavailable = await c.get(url);
      assert.match(unavailable.text, /không khả dụng/);
      assert.doesNotMatch(unavailable.text.split('<main id="main">')[1].split('</main>')[0], /id="co-qr"|pay-sandbox|<svg/);
    } finally { config.SEPAY_ACCOUNT = account; }
  });
  for (const va of ['SBSEPAYTESTVA', '']) {
    it(va ? 'VietQR dùng VA, webhook kiểm tra hai tài khoản và đọc mã từ content'
      : 'VietQR dùng tài khoản gốc, webhook không cần subAccount khi không có VA', async (t) => {
      const previous = config.SEPAY_VA;
      t.after(() => { config.SEPAY_VA = previous; });
      config.SEPAY_VA = va;
      const image = qr((await c.get(url)).text);
      assert.equal(image.searchParams.get('acc'), va || config.SEPAY_ACCOUNT);
      assert.equal(image.searchParams.get('des'), p.code);
      assert.equal(image.searchParams.get('amount'), String(p.amount));

      const data = { id: va ? 306 : 307, transferType: 'in', transferAmount: p.amount,
        accountNumber: config.SEPAY_ACCOUNT, code: va ? '' : p.code };
      const order = () => db.q1('SELECT status, payment_status FROM bookings WHERE id=?', [p.ref_id]);
      const transactions = () => db.q('SELECT payment_id, amount FROM bank_transactions WHERE gateway_txn_id=?', [String(data.id)]);
      if (va) {
        Object.assign(data, { subAccount: va, content: 'Thanh toan ' + p.code });
        for (const invalid of [{ accountNumber: 'wrong' }, { subAccount: 'wrong' }, { subAccount: undefined }]) {
          const rejected = await c.webhook({ ...data, ...invalid });
          assert.equal(rejected.status, 400);
          assert.equal(rejected.json().message, 'Sai tài khoản nhận');
          assert.deepEqual(read(), p);
          assert.equal(order().status, 'PENDING_PAYMENT');
          assert.equal(transactions().length, 0);
        }
      }
      for (const result of ['PAID', 'DUPLICATE']) {
        const response = await c.webhook(data);
        assert.equal(response.status, 200);
        assert.deepEqual(response.json(), { success: true, result });
        const payment = read(), booking = order();
        assert.equal(payment.status, 'PAID');
        assert.equal(payment.paid_amount, p.amount);
        assert.equal(booking.status, 'CONFIRMED');
        assert.equal(booking.payment_status, 'PAID');
        assert.deepEqual(transactions().map(row => [row.payment_id, row.amount]), [[p.id, p.amount]]);
      }
    });
  }
  it('webhook đến sau hạn trước tác vụ nền không cấp vé, không cho thanh toán lại', async () => {
    goTo(clock.fromDb(p.expires_at) + 1000);
    assert.doesNotMatch((await c.get(url)).text, /id="co-qr"|pay-sandbox|\/simulate/);
    await c.post(url + '/simulate');
    assert.equal(read().paid_amount, 0);
    assert.equal((await c.webhook({ id: 302, transferType: 'in', transferAmount: p.amount, code: p.code })).json().result, 'LATE');
    assert.equal(read().status, 'EXPIRED');
    assert.equal(db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id=?', [p.ref_id]), 0);
  });
  it('webhook kiểm tra tiền VND, tài khoản nhận, chiều giao dịch và mã mâu thuẫn', async () => {
    const data = { id: 303, transferType: 'in', transferAmount: p.amount, code: p.code };
    for (const transferAmount of [true, 1.25, '1e4', -1, null]) assert.equal((await c.webhook({ ...data, transferAmount })).status, 400);
    assert.equal((await c.webhook({ ...data, accountNumber: 'wrong' })).status, 400);
    assert.equal((await c.webhook({ ...data, transferType: 'out' })).json().result, 'IGNORED');
    assert.equal((await c.webhook({ ...data, id: 304, content: config.SEPAY_CODE_PREFIX + '00000000' })).json().result, 'UNMATCHED');
    assert.equal(read().paid_amount, 0);
  });
  it('IPN và webhook khác ID nhưng chung UUID không cộng tiền hoặc tạo hoàn trùng', async () => {
    body.transaction.id = 'e2c195be-c721-47eb-b323-99ab24e52d85';
    assert.equal((await send()).status, 200);
    const r = await c.webhook({ id: 305, transferType: 'in', code: p.code, transferAmount: p.amount, referenceCode: body.transaction.id });
    assert.equal(r.json().result, 'DUPLICATE');
    assert.equal(db.val('SELECT COUNT(*) FROM refunds WHERE payment_id=?', [p.id]), 0);
    assert.equal(require('../src/services/payments').qrInfo(read()).url, null);
  });
  async function checkTicket(path) {
    assert.equal(path, url + '/success');
    const detail = '/me/bookings/' + booking(p.ref_id).code;
    const count = () => db.val('SELECT COUNT(*) FROM bank_transactions WHERE payment_id=?', [p.id]);
    const before = count();
    const page = await c.get(path);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('cache-control'), /no-store/);
    assert.match(page.text, /Thanh toán thành công/);
    assert.ok(page.text.includes(`href="${detail}">Xem chi tiết đơn</a>`));
    assert.ok(page.text.includes('href="/me/bookings">Đơn của tôi</a>'));
    assert.equal((await c.get('/me/bookings')).status, 200);
    const qrOf = (html) => html.match(/class="qr">(<svg[\s\S]*?<\/svg>)/)[1];
    const original = (await c.get(detail)).text;
    assert.equal(qrOf(page.text), qrOf(original));
    assert.equal(qrOf((await c.get(path)).text), qrOf(original));
    assert.equal(count(), before);
    const tickets = db.q("SELECT code FROM access_codes WHERE booking_id=? AND status='ACTIVE'", [p.ref_id]);
    assert.equal(tickets.length, 1);
    assert.ok(original.includes(tickets[0].code));
    assert.ok(page.text.includes(tickets[0].code));
  }
  it('chặn truy cập vé khi chưa trả, sai chủ hoặc không còn mã hoạt động', async () => {
    const path = url + '/success';
    assert.equal((await c.get(path, { payment: 'success' })).location, url);
    assert.match((await new Client().get(path)).location, /^\/login/);
    await send();
    for (const who of ['khach2', 'letan']) assert.equal((await (await Client.as(who)).get(path)).status, 404);
    db.x("UPDATE access_codes SET status='REVOKED' WHERE booking_id=?", [p.ref_id]);
    const page = await c.get(path);
    assert.match(page.text, /không có vé QR còn hiệu lực/);
    assert.doesNotMatch(page.text, /class="qr"/);
    assert.equal(db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id=?', [p.ref_id]), 1);
  });
  it('IPN trước redirect đưa khách đến vé QR', async () => {
    body.customer = null;
    assert.equal((await send()).status, 200);
    const page = await c.get(url, { payment: 'success' });
    assert.equal(page.status, 302);
    await checkTicket(page.location);
  });
  it('redirect trước IPN khóa thanh toán, polling nhận đúng trang vé sau IPN trùng', async () => {
    assert.doesNotMatch((await c.get(url, { payment: 'checking' })).text, /pay-sandbox|qr\.sepay\.vn|\/simulate/);
    const page = await c.get(url, { payment: 'success' });
    assert.match(page.text, /Đang xác minh giao dịch, vui lòng chờ trong giây lát/);
    assert.match(page.text, /id="pay-locked"[^>]+disabled/);
    assert.doesNotMatch(page.text, /pay-sandbox|qr\.sepay\.vn|\/simulate/);
    const poll = async () => (await c.get('/api' + url + '/status')).json();
    assert.equal((await poll()).status, 'PENDING');
    assert.equal(db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id=?', [p.ref_id]), 0);
    const booking = db.q1('SELECT user_id, code FROM bookings WHERE id=?', [p.ref_id]);
    const notices = () => db.q("SELECT user_id FROM notifications WHERE kind='BOOKING' AND link=?", ['/me/bookings/' + booking.code]);
    assert.equal(notices().length, 0);
    for (let i = 0; i < 2; i++) assert.equal((await send()).status, 200);
    assert.deepEqual(notices().map(n => n.user_id), [booking.user_id]);
    const state = await poll();
    assert.equal(state.status, 'PAID');
    await checkTicket(state.next);
    assert.equal(db.val("SELECT COUNT(*) FROM audit_logs WHERE action='webhook.processed' AND entity_id=?", [p.code]), 2);
  });
  it('trang chờ báo sau 60 giây và vẫn tự chuyển khi polling nhận PAID', async () => {
    const script = (await c.get('/static/js/pay.js')).text;
    const nodes = { '#pay-box': { dataset: { code: p.code, paid: '0' } },
      '#pay-status': {}, '#pay-locked': { remove() {} }, '#pay-retry': { hidden: true } };
    const timers = new Map(), location = { replace(path) { this.href = path; } }, checks = [];
    let status = 'PENDING';
    const HP = {
      $: (key) => nodes[key],
      postJSON: async (path) => checks.push(path),
    };
    require('node:vm').runInNewContext(script, {
      window: { HP }, location,
      fetch: async (path, options) => {
        assert.equal(options.cache, 'no-store');
        return { ok: true, json: () => ({ status, paid_amount: 0, next: url + '/success' }) };
      },
      setTimeout(fn, delay) { const task = () => fn(); timers.set(task, delay); return task; },
      clearTimeout(fn) { timers.delete(fn); },
    });
    async function fire(delay) {
      await new Promise((resolve) => setImmediate(resolve));
      for (const [fn, ms] of [...timers]) {
        if (ms === delay) { timers.delete(fn); fn(); }
      }
    }
    await fire(3000);
    assert.deepEqual(checks, [url + '/verify']);
    await fire(60000);
    assert.match(nodes['#pay-status'].textContent, /chưa xác nhận/);
    assert.equal(nodes['#pay-retry'].hidden, false);
    status = 'PAID';
    await fire(3000);
    await fire(0);
    await fire(0);
    assert.equal(location.href, url + '/success');
    assert.equal(timers.size, 0);
  });
  it('hủy, lỗi hoặc hết hạn không cấp vé', async () => {
    for (const payment of ['error', 'cancel']) {
      const page = await c.get(url, { payment });
      assert.doesNotMatch(page.text, /pay-locked/);
      assert.match(page.text, payment === 'error' ? /SePay báo lỗi/ : /đã hủy thao tác/);
      assert.equal(read().status, 'PENDING');
    }
    goTo(clock.fromDb(p.expires_at) + 1000);
    require('../src/services/jobs').expirePending();
    const page = await c.get(url, { payment: 'success' });
    assert.match(page.text, /Đơn đã hết hạn/);
    assert.doesNotMatch(page.text, /pay-locked|pay-sandbox/);
    assert.equal(db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id=?', [p.ref_id]), 0);
  });
  function mockOrder(t, order) {
    const { SePayPgClient } = require('sepay-pg-node');
    const client = new SePayPgClient({ env: 'sandbox', merchant_id: 'test', secret_key: 'mock' });
    t.mock.method(Object.getPrototypeOf(client.order), 'retrieve', async (invoice) => {
      assert.equal(invoice, p.code);
      return { status: 200, data: { data: order } };
    });
  }
  it('REST xác minh trên máy chủ, IPN cùng UUID sau đó không thu hai lần', async (t) => {
    const path = url + '/verify';
    assert.equal((await c.req('POST', path)).status, 400);
    assert.equal((await (await Client.as('khach2')).post(path)).status, 404);
    body.transaction.id = 'e2c195be-c721-47eb-b323-99ab24e52d85';
    mockOrder(t, { ...body.order, transactions: [{ ...body.transaction, transaction_id: undefined }] });
    assert.equal((await c.post(path)).status, 202);
    assert.equal(read().status, 'PAID');
    assert.equal((await send()).status, 200);
    assert.equal(db.val('SELECT COUNT(*) FROM bank_transactions WHERE payment_id=?', [p.id]), 1);
    assert.equal(db.val('SELECT COUNT(*) FROM refunds WHERE payment_id=?', [p.id]), 0);
    await checkTicket((await c.get(url)).location);
  });
  it('REST từ chối sai hóa đơn, số tiền, trạng thái và không ghi đè IPN đến trước', async (t) => {
    const tx = { ...body.transaction, id: 'e2c195be-c721-47eb-b323-99ab24e52d85' };
    const order = { ...body.order, transactions: [tx] };
    mockOrder(t, order);
    const verify = () => require('../src/services/payments').verifySandbox(p);
    for (const [obj, key, bad] of [[order, 'order_invoice_number', 'OTHER'], [tx, 'transaction_amount', 1],
      [tx, 'transaction_status', 'FAILED'], [tx, 'transaction_currency', 'USD']]) {
      const saved = obj[key];
      obj[key] = bad;
      await assert.rejects(verify);
      obj[key] = saved;
      assert.equal(read().paid_amount, 0);
    }
    assert.equal((await send()).status, 200);
    await verify();
    assert.equal(db.val('SELECT COUNT(*) FROM bank_transactions WHERE payment_id=?', [p.id]), 1);
  });
  it('khóa IPN độc lập và bắt buộc', async () => {
    for (const key of ['', 'mock-signing']) assert.equal((await send(body, key)).status, 401);
    config.SEPAY_IPN_SECRET_KEY = '';
    assert.equal((await send()).status, 503);
    assert.equal(read().paid_amount, 0);
  });
  for (const customer of [null, undefined]) {
    it(`ghi nhận IPN đúng một lần khi ${customer === null ? 'customer là null' : 'thiếu trường customer'}`, async () => {
      if (customer === undefined) delete body.customer;
      else body.customer = customer;
      for (let i = 0; i < 2; i++) {
        const response = await send();
        assert.equal(response.status, 200);
        assert.deepEqual(response.json(), { success: true });
        assert.equal(read().status, 'PAID');
        assert.equal(read().paid_amount, p.amount);
        assert.equal(booking(p.ref_id).status, 'CONFIRMED');
        assert.equal(db.val('SELECT COUNT(*) FROM bank_transactions WHERE payment_id=? AND gateway_txn_id=?',
          [p.id, body.transaction.transaction_id]), 1);
      }
    });
  }
  it('từ chối customer sai kiểu và không ghi giao dịch', async () => {
    for (const customer of [false, true, 0, 123, '', 'khach', []]) {
      assert.equal((await send({ ...body, customer })).status, 400);
    }
    assert.equal(read().status, 'PENDING');
    assert.equal(read().paid_amount, 0);
    assert.equal(db.val('SELECT COUNT(*) FROM bank_transactions WHERE payment_id=?', [p.id]), 0);
  });
  it('xác nhận một lần kể cả khi webhook cũ gửi cùng id', async () => {
    for (let i = 0; i < 2; i++) assert.deepEqual((await send()).json(), { success: true });
    assert.equal((await c.webhook({ id: 'tx01', code: p.code, transferType: 'in', transferAmount: p.amount })).json().result, 'DUPLICATE');
    assert.equal(read().status, 'PAID');
    assert.equal(booking(p.ref_id).status, 'CONFIRMED');
    assert.equal(db.val('SELECT COUNT(*) FROM bank_transactions WHERE payment_id=?', [p.id]), 1);
    assert.equal((await c.get(url)).status, 302);
  });
  it('lỗi ghi sổ phải hoàn tác xác nhận và cho phép SePay gửi lại', async () => {
    db.x("CREATE TEMP TRIGGER fail_ipn BEFORE INSERT ON bank_transactions BEGIN SELECT RAISE(ABORT, 'test'); END");
    const failed = await send();
    assert.equal(failed.status, 500);
    assert.equal(failed.json().success, false);
    assert.equal(read().status, 'PENDING');
    assert.equal(booking(p.ref_id).status, 'PENDING_PAYMENT');
    db.x('DROP TRIGGER fail_ipn');
    assert.equal((await send()).status, 200);
    assert.equal(read().status, 'PAID');
  });
  it('từ chối thông báo sai, không ghi tiền', async () => {
    const order = (x) => ({ ...body, order: { ...body.order, ...x } });
    const tx = (x) => ({ ...body, transaction: { ...body.transaction, ...x } });
    for (const bad of [null, {}, [], { ...body, notification_type: 'TRANSACTION_VOID' },
      order({ order_status: 'VOID' }), order({ order_invoice_number: 'HPUNKNOWN' }), order({ order_amount: 1 }),
      tx({ transaction_currency: 'USD' }), tx({ transaction_status: 'FAILED' }), tx({ transaction_id: '' }),
      ...[null, 0, -1, true, [], '1e4', '1.01'].map(transaction_amount => tx({ transaction_amount }))]) {
      assert.equal((await send(bad)).status, 400);
    }
    assert.equal(read().paid_amount, 0);
  });
  it('chuyển thiếu, chuyển bù và ghi hoàn phần thừa', async () => {
    body.transaction.transaction_amount = p.amount - 5000;
    assert.equal((await send()).status, 200);
    assert.equal(read().status, 'UNDERPAID');
    const page = await c.get(url);
    assert.match(page.text, /name="order_amount" value="5000"/);
    body.order.order_invoice_number += '_' + read().paid_amount;
    assert.ok(page.text.includes(body.order.order_invoice_number));
    body.order.order_amount = 5000;
    body.transaction.transaction_id = 'tx02';
    body.transaction.transaction_amount = 6000;
    assert.equal((await send()).status, 200);
    assert.equal(read().status, 'PAID');
    assert.equal(db.val("SELECT amount FROM refunds WHERE payment_id=? AND status='DUE'", [p.id]), 1000);
  });
  it('quá giờ giữ chỗ trước khi tác vụ nền chạy', async () => {
    goTo(clock.fromDb(p.expires_at) + 1000);
    assert.doesNotMatch((await c.get(url)).text, /pay-sandbox/);
    assert.equal((await send()).status, 200);
    assert.equal(read().status, 'EXPIRED');
    assert.equal(db.val('SELECT status FROM bank_transactions WHERE payment_id=?', [p.id]), 'LATE');
  });
});

describe('Hàm nền', () => {
  it('làm tròn, định dạng tiền và JSON giống bản Python', () => {
    assert.deepEqual([0.5, 1.5, 2.5, 2.4, 2.6, -0.5].map((x) => py.round(x) + 0), [0, 2, 2, 2, 3, 0]);
    assert.equal(clock.vnd(1234567), '1.234.567đ');
    assert.equal(clock.vnd(null), '0đ');
    assert.equal(py.dumps({ a: 1, b: [true, null], c: 'Đ', d: py.asFloat(2) }), '{"a": 1, "b": [true, null], "c": "Đ", "d": 2.0}');
    assert.throws(() => clock.parseLocal('2026-02-30', '10:00'), py.ValueError);
  });
  it('đọc được mật khẩu do bản Python (werkzeug) tạo', () => {
    const h = 'scrypt:32768:8:1$abcdefgh12345678$' + require('node:crypto').scryptSync('HubPass@123', 'abcdefgh12345678', 64, { N: 32768, r: 8, p: 1, maxmem: 2 ** 28 }).toString('hex');
    assert.ok(checkPassword(h, 'HubPass@123'));
    assert.ok(!checkPassword(h, 'sai'));
    assert.ok(checkPassword(hashPassword('Xin chào 1'), 'Xin chào 1'));
  });
  it('mã QR có kích thước đúng và từ chối nội dung quá dài', () => {
    assert.equal(qr.makeMatrix('HUBPASS:ABCD2345').length, 25);
    assert.throws(() => qr.makeMatrix('x'.repeat(300)));
  });
});

describe('F04 - Ngày giờ đặt phòng mặc định', () => {
  const cases = [
    ['05:00', 0, '07:00'],
    ['08:10', 0, '09:00'],
    ['20:29', 0, '21:00'],
    ['20:31', 1, '07:00'],
    ['23:56', 1, '07:00']
  ];

  for (const [time, days, expected] of cases) {
    it(`Truy cập lúc ${time} → ${days ? 'ngày mai' : 'hôm nay'
      } ${expected}`, async () => {
        const today = clock.localToday();
        goTo(clock.parseLocal(today, time));

        const date = clock.parseDay(today)
          .plus(days * clock.DAY)
          .strftime('%Y-%m-%d');

        const c = new Client();
        const res = await c.get('/');

        assert.equal(res.status, 200);

        function inputValue(id) {
          const tag = res.text.match(
            new RegExp(`<input\\b[^>]*id="${id}"[^>]*>`)
          );

          assert.ok(tag);
          return tag[0].match(/\bvalue="([^"]*)"/)?.[1];
        }

        assert.equal(inputValue('s-date'), date);
        const startSelect = res.text.match(
          /<select\b[^>]*id="s-start"[^>]*>([\s\S]*?)<\/select>/
        );

        assert.ok(startSelect);

        const selectedStart = startSelect[1].match(
          /<option\b[^>]*value="([^"]*)"/
        )?.[1];

        assert.equal(selectedStart, expected);
      });
  }
});

describe('F04 - Giới hạn khung giờ tìm phòng', () => {

  const cases = [
    [30, [
      { start: '19:30', hours: [1, 2] },
      { start: '20:00', hours: [1, 2] },
      { start: '20:30', hours: [1] },
      { start: '21:00', hours: [1] }
    ]],
    [60, [
      { start: '20:00', hours: [1, 2] },
      { start: '21:00', hours: [1] }
    ]]
  ];

  for (const [step, expected] of cases) {
    it(`Loại bỏ giờ đã qua và thời lượng vượt giờ đóng cửa (bước ${step} phút)`, async () => {
      settings.setValue('slot_minutes', step);
      const today = clock.localToday();
      goTo(clock.parseLocal(today, '18:42'));

      const c = new Client();
      const res = await c.get('/api/booking-options', { date: today });

      assert.equal(res.status, 200);
      assert.deepEqual(res.json().slots, expected);
    });
  }

  it('Hết giờ đặt hôm nay nhưng vẫn đặt được ngày mai', async () => {
    const today = clock.localToday();
    goTo(clock.parseLocal(today, '20:35'));

    const tomorrow = clock.parseDay(today)
      .plus(clock.DAY)
      .strftime('%Y-%m-%d');

    const c = new Client();

    const current = await c.get('/api/booking-options', {
      date: today
    });

    assert.equal(current.status, 200);
    assert.deepEqual(current.json().slots, []);

    const next = await c.get('/api/booking-options', {
      date: tomorrow
    });

    assert.equal(next.status, 200);

    const slots = next.json().slots;

    assert.deepEqual(slots[0], {
      start: '07:00',
      hours: [1, 2, 3, 4, 5, 6, 7, 8]
    });

    assert.deepEqual(slots.at(-1), {
      start: '21:00',
      hours: [1]
    });
  });

  it('Không trả khung giờ cho ngày ngoài hạn đặt phòng', async () => {
    const today = clock.parseDay(clock.localToday());

    const dates = [
      today.minus(clock.DAY).strftime('%Y-%m-%d'),
      today.plus(31 * clock.DAY).strftime('%Y-%m-%d')
    ];

    const c = new Client();

    for (const date of dates) {
      const res = await c.get('/api/booking-options', {
        date
      });

      assert.equal(res.status, 200);
      assert.deepEqual(res.json().slots, []);
    }
  });

});

describe('F04 - Đồng bộ trạng thái bảng giờ', () => {

  it('Không cho bấm các ô giờ không đủ điều kiện đặt', async () => {
    const today = clock.localToday();
    goTo(clock.parseLocal(today, '18:42'));

    const c = new Client();
    const res = await c.get('/');

    assert.equal(res.status, 200);

    const inactive = Array.from(
      res.text.matchAll(
        /<span\b[^>]*class="cell past"[^>]*data-board-start="([^"]+)"/g
      ),
      m => m[1]
    );

    assert.ok(inactive.includes('18:00'));
    assert.ok(inactive.includes('19:00'));

    const active = Array.from(
      res.text.matchAll(
        /<a\b[^>]*data-board-start="([^"]+)"/g
      ),
      m => m[1]
    );

    assert.ok(active.length > 0);

    assert.ok(active.every(
      time => ['20:00', '21:00'].includes(time)
    ));
  });

  it('Bảng giờ ngày mai điều hướng đúng ngày đặt phòng', async () => {
    const today = clock.localToday();
    goTo(clock.parseLocal(today, '20:35'));

    const tomorrow = clock.parseDay(today)
      .plus(clock.DAY)
      .strftime('%Y-%m-%d');

    const c = new Client();
    const res = await c.get('/');

    assert.equal(res.status, 200);

    assert.ok(
      res.text.includes(`data-board-date="${tomorrow}"`)
    );

    assert.match(res.text, /class="deck"/);
    assert.match(res.text, /class="cube-wrap"/);
    assert.match(res.text, /<tr\b[^>]*data-type="[^"]+"/);
    assert.match(res.text, /js\/home-preview\.js/);
    assert.match(res.text, /js\/home_booking\.js/);

    const links = Array.from(
      res.text.matchAll(
        /<a\b[^>]*href="([^"]*)"[^>]*data-board-start="([^"]+)"/g
      )
    );

    assert.ok(links.length > 0);

    for (const [, href, start] of links) {
      const url = new URL(
        href.replace(/&amp;/g, '&'),
        'http://localhost'
      );

      assert.equal(url.pathname, '/rooms');
      assert.equal(url.searchParams.get('date'), tomorrow);
      assert.equal(url.searchParams.get('start'), start);
      assert.equal(url.searchParams.get('hours'), '1');
    }
  });

});

describe('Đặt phòng', () => {
  it('đặt → webhook SePay → vé QR → check-in → check-out → đánh giá', async () => {
    const c = await Client.as('khach'), r = await c.post('/book', form());
    assert.match(r.location, /^\/pay\/HP/);
    const code = r.location.split('/').at(-1), p = db.q1('SELECT * FROM payments WHERE code=?', [code]);
    assert.match((await c.get(r.location)).text, /qr\.sepay\.vn/);
    assert.equal((await c.webhook({ id: 777, transferType: 'in', transferAmount: p.amount, content: `${code} thanh toan` })).json().result, 'PAID');
    const b = booking(p.ref_id), ac = db.q1('SELECT * FROM access_codes WHERE booking_id=?', [b.id]);
    assert.equal(b.status, 'CONFIRMED');
    const page = (await c.get(`/me/bookings/${b.code}`)).text;
    assert.ok(page.includes(ac.code) && page.includes('<svg'));
    const s = await Client.as('letan');
    goTo(clock.fromDb(b.start_at));
    await s.post('/staff/checkin', { code: `hubpass:${ac.code}` });
    assert.equal(booking(b.id).status, 'IN_USE');
    goTo(clock.fromDb(b.end_at));
    await s.post(`/staff/booking/${b.code}/checkout`);
    assert.equal(booking(b.id).status, 'COMPLETED');
    await c.post(`/me/bookings/${b.code}/review`, { rating: '5', comment: '<script>alert(1)</script> tốt' });
    const html = (await c.get(`/rooms/${b.room_id}`)).text;
    assert.ok(!html.includes('<script>alert(1)') && html.includes('&lt;script&gt;alert(1)'));
  });
  it('hai khách cùng đặt một giờ: chỉ một người giữ được chỗ', async () => {
    const [a, b] = [await Client.as('khach'), await Client.as('khach2')], [ta, tb] = [await a.csrf(), await b.csrf()];
    const send = (c, t) => c.req('POST', '/book', { body: new URLSearchParams({ ...form(), csrf_token: t }) });
    const codes = (await Promise.all([send(a, ta), send(b, tb)])).map((r) => r.status).sort();
    assert.deepEqual(codes, [200, 302]);
    assert.equal(db.val('SELECT COUNT(*) FROM bookings WHERE start_at>?', [clock.nowDb()]), 1);
  });
  it('đơn không trả tiền tự hết hạn và nhả phòng', async () => {
    const c = await Client.as('khach');
    await c.post('/book', form({ qty_5: '2' }));
    assert.equal(db.val('SELECT stock FROM fnb_items WHERE id=5'), 198);
    goTo(clock.now().plus(11 * clock.MIN));
    require('../src/services/jobs').runAll();
    assert.equal(db.q1('SELECT status FROM bookings ORDER BY id DESC').status, 'EXPIRED');
    assert.equal(db.val('SELECT stock FROM fnb_items WHERE id=5'), 200);
    assert.match((await c.post('/book', form())).location, /^\/pay/);
  });
  it('hủy sớm hoàn 100%, hủy sát giờ hoàn 50%', async () => {
    const c = await Client.as('khach'), b1 = await paidBooking(c, { start: '14:00' }), b2 = await paidBooking(c);
    await c.post(`/me/bookings/${b1.code}/cancel`);
    goTo(clock.fromDb(b2.start_at).minus(3 * clock.HOUR));
    await c.post(`/me/bookings/${b2.code}/cancel`);
    assert.deepEqual(db.q('SELECT amount FROM refunds ORDER BY id').map((r) => r.amount), [b1.total_amount, py.round(b2.total_amount / 2000) * 1000]);
  });
  it('thiếu tiền, thừa tiền, chuyển trùng', async () => {
    const c = await Client.as('khach'), code = (await c.post('/book', form())).location.split('/').at(-1), amt = db.val('SELECT amount FROM payments WHERE code=?', [code]);
    const hook = async (id, transferAmount) => (await c.webhook({ id, transferType: 'in', transferAmount, code })).json().result;
    assert.equal(await hook(1, amt - 10000), 'UNDERPAID');
    assert.equal(await hook(1, amt), 'DUPLICATE');
    assert.equal(await hook(2, 15000), 'PAID');
    assert.equal(await hook(3, 7000), 'DUP');
    assert.deepEqual(db.q('SELECT amount FROM refunds ORDER BY id').map((r) => r.amount), [5000, 7000]);
  });
  it('khách vãng lai trả tiền mặt phải mở ca trước', async () => {
    const s = await Client.as('letan'), data = form({ name: 'Khách quầy', method: 'cash' });
    assert.match((await s.post('/staff/walkin', data)).text, /mở ca/);
    await s.post('/staff/shift', { do: 'open', opening_cash: '100000' });
    assert.equal((await s.post('/staff/walkin', data)).status, 302);
    const p = db.q1('SELECT * FROM payments ORDER BY id DESC');
    assert.deepEqual([p.method, p.status, !!p.shift_id], ['CASH', 'PAID', true]);
  });
  it('thanh toán đồ ăn giữ điều hướng cũ, không hiển thị vé của booking', async () => {
    const c = await Client.as('khach'), b = await paidBooking(c);
    const ac = db.val('SELECT code FROM access_codes WHERE booking_id=?', [b.id]);
    goTo(clock.fromDb(b.start_at));
    await (await Client.as('letan')).post('/staff/checkin', { code: ac });
    const item = db.val("SELECT id FROM fnb_items WHERE status='AVAILABLE' AND (stock IS NULL OR stock>0) LIMIT 1");
    const { location } = await c.post(`/me/bookings/${b.code}/order`, { agree: '1', ['qty_' + item]: 1 });
    assert.match(location, /^\/pay\//);
    assert.match((await c.get(location)).text, /Tiền món/);
    await c.post(location + '/simulate', { mode: 'exact' });
    assert.equal((await c.get(location)).location, '/me/bookings');
    assert.equal((await c.get('/api' + location + '/status')).json().next, '/me/bookings');
    const receipt = await c.get(location + '/success');
    assert.match(receipt.text, /không kèm vé QR/);
    assert.doesNotMatch(receipt.text, /class="qr"/);
    assert.ok(!receipt.text.includes(ac));
  });
  it('mua combo, nhận nước một lần, check-in/out', async () => {
    const c = await Client.as('khach'), r = await c.post('/combos/buy', { agree: '1', combo: '1', date: clock.localToday(), voucher: 'COMBO5K' });
    const summary = (await c.get(r.location)).text;
    assert.match(summary, /Giá combo/);
    assert.match(summary, /Voucher/);
    await c.post(`${r.location}/simulate`, { mode: 'exact' });
    const o = () => db.q1('SELECT * FROM combo_orders'), s = await Client.as('letan');
    assert.deepEqual([o().status, o().total_amount], ['CONFIRMED', 64000]);
    const path = r.location + '/success';
    assert.equal((await c.get(r.location)).location, path);
    assert.equal((await c.get('/api' + r.location + '/status')).json().next, path);
    const page = await c.get(path), detail = '/me/combos/' + o().code;
    assert.ok(page.text.includes(`href="${detail}">Xem chi tiết đơn</a>`));
    assert.ok(page.text.includes('href="/me/combos">Đơn của tôi</a>'));
    const svg = page.text.match(/class="qr">(<svg[\s\S]*?<\/svg>)/)[1];
    assert.ok((await c.get(detail)).text.includes(svg));
    assert.equal((await c.get('/me/combos')).status, 200);
    for (const a of ['checkin', 'claim', 'claim', 'checkout']) await s.post(`/staff/combos/${o().id}/${a}`);
    assert.equal(o().status, 'COMPLETED');
    assert.equal(db.val("SELECT COUNT(*) FROM audit_logs WHERE action='combo.claim_drink'"), 1);
  });
  it('combo theo giờ: đủ số ly, báo quá giờ, không bán khi sát giờ đóng cửa', async () => {
    const id = db.val("SELECT id FROM combos WHERE hours=3"), today = clock.localToday(), c = await Client.as('khach'), s = await Client.as('letan');
    db.x('UPDATE combos SET drink_qty=2 WHERE id=?', [id]);
    const r = await c.post('/combos/buy', { agree: '1', combo: id, date: today });
    await c.post(`${r.location}/simulate`, { mode: 'exact' });
    db.x('UPDATE combos SET hours=1, drink_qty=1 WHERE id=?', [id]);      // đơn đã mua không đổi theo
    const o = () => db.q1('SELECT * FROM combo_orders');
    for (const a of ['checkin', 'claim', 'claim', 'claim']) await s.post(`/staff/combos/${o().id}/${a}`);
    assert.deepEqual([o().hours, o().drink_qty, o().drinks_claimed], [3, 2, 2]);
    assert.match((await c.get(`/me/combos/${o().code}`)).text, /Ngồi đến<\/dt><dd>12:00/);
    assert.doesNotMatch((await s.get('/staff/combos')).text, /Quá giờ/);
    goTo(clock.now().plus(3 * clock.HOUR + clock.MIN));
    assert.match((await s.get('/staff/combos')).text, /Quá giờ/);
    db.x('UPDATE combos SET hours=5 WHERE id=?', [id]);
    goTo(clock.parseLocal(today, '18:00'));
    await c.post('/combos/buy', { agree: '1', combo: id, date: today });
    assert.equal(db.val('SELECT COUNT(*) FROM combo_orders'), 1);
    assert.equal((await c.post('/combos/buy', { agree: '1', combo: id, date: day(1) })).status, 302);
    assert.equal(db.val('SELECT COUNT(*) FROM combo_orders'), 2);
  });
  it('ưu đãi combo tăng theo số giờ và hiện trên trang bán', async () => {
    const pct = (w) => db.val(`SELECT 100.0*(list_price-price)/list_price FROM combos WHERE ${w}`);
    const p = [pct('hours=3'), pct('hours=5'), pct('hours=0 AND id=1'), pct('hours=0 AND drink_qty=2')].map(Number);
    assert.deepEqual(p, [...p].sort((a, b) => a - b));
    const html = (await new Client().get('/combos')).text;
    for (const t of ['3 giờ từ lúc check-in', '5 giờ từ lúc check-in', '2 ly nước', 'Tiết kiệm 99.000']) assert.ok(html.includes(t), t);
  });
  it('CSDL bản cũ được thêm cột combo, giữ dữ liệu', () => {
    const uid = db.val('SELECT id FROM users'), at = clock.nowDb();
    db.insert('combo_orders', { code: 'CBOLD', user_id: uid, customer_name: 'A', combo_id: 1, use_date: clock.localToday(), base_amount: 1, total_amount: 1, created_at: at, drink_claimed_at: at });
    for (const [t, col] of [['bookings', 'seat_codes'], ['combo_orders', 'seat_codes'], ['combos', 'hours'], ['combos', 'drink_qty'], ['combos', 'list_price'], ['combo_orders', 'hours'], ['combo_orders', 'drink_qty'], ['combo_orders', 'drinks_claimed']]) db.x(`ALTER TABLE ${t} DROP COLUMN ${col}`);
    db.open();
    const o = db.q1("SELECT * FROM combo_orders WHERE code='CBOLD'");
    assert.deepEqual([o.hours, o.drink_qty, o.drinks_claimed, db.val('SELECT COUNT(*) FROM combos')], [0, 1, 1, 5]);
  });
});

describe('Chọn ghế', () => {
  const hall = () => room('Khu học chung'), seatForm = (x) => form({ room: hall().id, scope: 'SEATS', people: '1', ...x });
  const map = async (c, q) => (await c.get(`/api/rooms/${hall().id}/seats`, q)).json();
  const last = () => db.q1('SELECT * FROM bookings ORDER BY id DESC');
  it('mặt bằng đủ 100 ghế, đơn mang mã ghế sơ đồ cũ vẫn được chừa chỗ', async () => {
    const seats = require('../src/services/seats'), t = seats.layout({ capacity: 100 }), codes = t.flatMap((x) => x.seats), count = (k) => t.filter((x) => x.kind === k).flatMap((x) => x.seats).length;
    assert.deepEqual([codes.length, new Set(codes).size, count('bar'), count('long'), count('cafe')], [100, 100, 20, 40, 40]);
    assert.deepEqual([37, 110].map((capacity) => seats.layout({ capacity }).flatMap((x) => x.seats).length), [37, 110]);
    const a = await Client.as('khach'), x = await paidBooking(a, seatForm({ seat_codes: 'L1-1,L1-2' }));
    db.x("UPDATE bookings SET seat_codes='C4,C5' WHERE id=?", [x.id]);
    const w = [clock.fromDb(x.start_at), clock.fromDb(x.end_at)], { codes: busy, loose } = seats.taken(hall(), ...w);
    assert.deepEqual([busy.size, loose], [0, 2]);
    assert.throws(() => seats.assign(hall(), ...w, 99), /Không còn đủ ghế/);
    await a.post(`/me/bookings/${x.code}/extend`, { agree: '1', minutes: '60' });
    assert.ok(booking(x.id).pending_end_at);
  });
  it('giữ đúng ghế đã chọn, không cho trùng giữa đặt giờ và combo', async () => {
    const a = await Client.as('khach'), b = await Client.as('khach2'), date = weekday(), n = db.val('SELECT COUNT(*) FROM bookings');
    assert.match((await a.post('/book', seatForm({ seat_codes: 'L2-5,L2-4' }))).location, /^\/pay\//);
    assert.deepEqual([last().seat_codes, last().seats, last().people], ['L2-4,L2-5', 2, 2]);
    assert.deepEqual((await map(b, { date, start: '11:00', hours: '1' })).taken, ['L2-4', 'L2-5']);
    assert.deepEqual((await map(b, { date, start: '12:00', hours: '1' })).taken, []);
    assert.match((await b.post('/book', seatForm({ seat_codes: 'L2-5' }))).text, /Ghế L2-5 đã có người chọn/);
    await b.post('/combos/buy', { agree: '1', combo: '1', date, seat: 'L2-4' });
    assert.equal(db.val('SELECT COUNT(*) FROM combo_orders'), 0);
    await b.post('/combos/buy', { agree: '1', combo: '1', date, seat: 'T3-1' });
    assert.equal(db.val('SELECT seat_codes FROM combo_orders'), 'T3-1');
    assert.equal((await a.get('/api/quote', seatForm({ start: '19:00', seat_codes: 'T3-1' }))).json().ok, false);
    assert.equal(db.val('SELECT COUNT(*) FROM bookings'), n + 1);
  });
  it('tự xếp ghế liền nhau, từ chối ghế sai', async () => {
    const a = await Client.as('khach'), b = await Client.as('khach2');
    await a.post('/book', seatForm({ seat_codes: 'L1-3' }));
    await b.post('/book', seatForm({ people: '4' }));
    assert.equal(last().seat_codes, 'L1-6,L1-7,L1-8,L1-9');
    await b.post('/combos/buy', { agree: '1', combo: '1', date: weekday() });
    assert.equal(db.val('SELECT seat_codes FROM combo_orders'), 'L1-1');
    for (const s of ['Z9', 'W21', "W1' OR 1=1"]) assert.match((await b.post('/book', seatForm({ seat_codes: s }))).text, /Ghế không có trong sơ đồ/);
  });
  it('hủy thì nhả ghế, đổi lịch và gia hạn xử lý ghế bận', async () => {
    const a = await Client.as('khach'), b = await Client.as('khach2'), date = weekday();
    const x = await paidBooking(a, seatForm({ seat_codes: 'W1' })), y = await paidBooking(b, seatForm({ start: '12:00', seat_codes: 'W1' }));
    await a.post(`/me/bookings/${x.code}/extend`, { agree: '1', minutes: '60' });
    assert.equal(booking(x.id).pending_end_at, null);
    await a.post(`/me/bookings/${x.code}/reschedule`, { date, start: '12:00' });
    assert.deepEqual([booking(x.id).start_at, booking(x.id).seat_codes], [booking(y.id).start_at, 'L1-1']);
    await b.post(`/me/bookings/${y.code}/cancel`);
    assert.deepEqual((await map(a, { date, start: '12:00', hours: '1' })).taken, ['L1-1']);
  });
  it('đặt theo giờ và combo dùng chung đủ 100 chỗ, không còn hạn mức 60/40', async () => {
    const combos = require('../src/services/combos'), bookings = require('../src/services/bookings'), date = weekday(), h = hall(), at = (t) => clock.parseLocal(date, t);
    const c = await Client.as('khach'), left = async (start) => (await map(c, { date, ...(start && { start, hours: '2' }) })).left;
    for (let i = 0; i < 41; i++) combos.createOrder(1, date);
    assert.deepEqual([combos.dayStatus(date).left, await left(), await left('10:00')], [59, 59, 59]);
    const seats = async (n, start = '10:00') => c.get('/api/quote', { room: h.id, scope: 'SEATS', date, start, hours: '2', people: n });
    assert.deepEqual([(await seats(59)).json().ok, (await seats(60)).json().ok], [true, false]);
    bookings.createHold(h, at('10:00'), at('12:00'), { scope: 'SEATS', seats: 59, customerName: 'Đoàn khách' });
    assert.deepEqual([await left('10:00'), await left('14:00'), await left()], [0, 59, 0]);
    assert.throws(() => combos.createOrder(1, date), /không còn ghế trống cả ngày/);
    db.x("UPDATE combo_orders SET status='CANCELLED_BY_CUSTOMER' WHERE id=(SELECT MAX(id) FROM combo_orders)");
    const [o] = combos.createOrder(1, date);
    assert.equal(db.val("SELECT COUNT(*) FROM combo_orders WHERE status='PENDING_PAYMENT' AND seat_codes=?", [o.seat_codes]), 1);
    assert.equal(await left('10:00'), 0);
    assert.ok(!(await c.get('/combos', { date })).text.includes('Khu combo'));
    assert.ok(!(await (await Client.as('admin')).get('/admin/settings')).text.includes('quota'));
  });
  it('sơ đồ không lộ thông tin khách, nhân viên chọn ghế tại quầy', async () => {
    const s = await Client.as('letan'), date = clock.localToday();
    await s.post('/staff/shift', { do: 'open', opening_cash: '0' });
    await s.post('/staff/walkin', seatForm({ date, start: '09:00', name: 'Khách quầy', method: 'cash', seat_codes: 'W1,W2' }));
    await s.post('/staff/combos/sell', { combo: '1', name: 'Khách combo', method: 'cash', seat: 'T10-4' });
    const m = await map(new Client(), { date });
    assert.deepEqual([Object.keys(m).sort(), m.taken.sort(), m.tables.length, m.left], [['left', 'ok', 'tables', 'taken'], ['T10-4', 'W1', 'W2'], 16, 97]);
    assert.match((await s.get('/staff/combos')).text, /T10-4/);
    assert.equal((await new Client().get(`/api/rooms/${room().id}/seats`, { date })).status, 404);
    assert.equal((await map(new Client(), { date: '2026-99-99' })).ok, false);
  });
});

describe('Bảo mật', () => {
  it('POST thiếu hoặc sai CSRF bị chặn', async () => {
    const c = await Client.as('khach');
    assert.equal((await c.req('POST', '/logout')).status, 400);
    assert.equal((await c.req('POST', '/logout', { body: new URLSearchParams({ csrf_token: 'sai' }) })).status, 400);
    assert.equal((await c.post('/logout')).status, 302);
  });
  it('webhook và cửa IoT cần khóa riêng', async () => {
    const c = new Client();
    assert.equal((await c.webhook({ id: 1 }, 'sai')).status, 401);
    assert.equal((await c.req('POST', '/api/iot/open', { body: '{}', headers: { 'content-type': 'application/json' } })).status, 401);
  });
  it('phân quyền theo vai trò', async () => {
    const M = { khach: { '/me': 200, '/staff': 403, '/admin': 403 }, letan: { '/staff': 200, '/admin/bookings': 200, '/admin': 403 }, fnb: { '/staff/fnb': 200, '/staff': 403 }, admin: { '/admin': 200, '/staff': 200 } };
    for (const [who, pages] of Object.entries(M)) {
      const c = await Client.as(who);
      for (const [u, st] of Object.entries(pages)) assert.equal((await c.get(u)).status, st, `${who} ${u}`);
    }
    assert.match((await new Client().get('/me')).location, /^\/login\?next=/);
  });
  it('không xem hay sửa được đơn của người khác', async () => {
    const b = await paidBooking(await Client.as('khach')), other = await Client.as('khach2'), code = db.val("SELECT code FROM payments WHERE ref_type='booking' AND ref_id=?", [b.id]);
    for (const u of [`/me/bookings/${b.code}`, `/pay/${code}`, `/api/pay/${code}/status`]) assert.equal((await other.get(u)).status, 404, u);
    assert.equal((await other.post(`/me/bookings/${b.code}/cancel`)).status, 404);
    assert.equal((await (await Client.as('letan')).post(`/staff/booking/${b.code}/cancel`, { facility: '1' })).status, 403);
  });
  it('khóa tạm sau 5 lần sai mật khẩu, giới hạn theo IP', async () => {
    const c = new Client();
    for (let i = 0; i < 5; i++) assert.equal((await c.login('khach', 'sai')).status, 401);
    assert.equal((await c.login('khach')).status, 403);
    const st = [];
    for (let i = 0; i < 20; i++) st.push((await c.login(`u${i}@x.vn`, 'sai')).status);
    assert.ok(st.includes(429));
  });
  it('không chuyển hướng ra ngoài, cookie giả bị bỏ qua', async () => {
    for (const next of ['//evil.com', 'https://evil.com', '/\\evil.com']) assert.equal((await new Client().post('/login', { email: 'khach@hubpass.local', password: 'HubPass@123', next })).location, '/me');
    const c = await Client.as('khach');
    c.cookie = `${c.cookie.slice(0, -3)}abc`;
    assert.equal((await c.get('/me')).status, 302);
  });
  it('header an toàn, cookie HttpOnly, dữ liệu xấu không làm hỏng trang', async () => {
    const c = new Client(), r = await c.get('/');
    assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
    assert.match((await c.login('khach')).headers.get('set-cookie'), /HttpOnly.*SameSite=Lax/);
    assert.equal((await c.get('/rooms', { am: "' OR 1=1 --", type: '1; DROP TABLE users', max_price: '9'.repeat(40) })).status, 200);
    assert.equal((await c.get('/p/%ff')).status, 400);
    assert.equal((await c.get('/static/../config.py')).status, 404);
    assert.equal((await c.get('/static/%2e%2e%2fconfig.py')).status >= 400, true);
    assert.equal((await c.req('POST', '/login', { body: 'a='.padEnd(1.2e6, 'x'), headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status, 413);
  });
  it('đăng ký kiểm tra email, tên miền và số điện thoại Việt Nam bắt buộc', async () => {
    const c = new Client(), d = { full_name: 'Minh Tùng', email: 'tung@sv.ueh.edu.vn', phone: '0912345678', password: 'Matkhau123', password2: 'Matkhau123' };
    for (const email of ['t..ung@x.vn', 'tung@-x.vn', 'tung@x..vn', 'tung@x.c', 'tung@@gmail.com', 'a'.repeat(65) + '@x.vn', 'a@' + 'x'.repeat(64) + '.vn'])
      assert.match((await c.post('/register', { ...d, email })).text, /email hoặc tên miền không hợp lệ/);
    for (const phone of ['', '0112345678', '091234567', '+840912345678', '09+12345678', '091234567a']) {
      const r = await c.post('/register', { ...d, phone });
      assert.equal(r.status, 400);
      assert.match(r.text, phone ? /Số điện thoại Việt Nam không hợp lệ/ : /Vui lòng nhập số điện thoại/);
    }
    for (const [domain, expected] of [['gmil.com', 'gmail.com'], ['gmial.com', 'gmail.com'], ['outloook.com', 'outlook.com'], ['yahoo.con', 'yahoo.com']]) {
      const r = await c.post('/register', { ...d, email: 'tung@' + domain });
      assert.equal(r.status, 400);
      assert.ok(r.text.includes('tung@' + expected));
      assert.match(r.text, /name="confirm_email"/);
    }
    const invalid = await c.post('/register', { ...d, email: 'tung@gmailcom', confirm_email: 'tung@gmailcom' });
    assert.equal(invalid.status, 400);
    assert.match(invalid.text, /tung@gmail\.com/);
    assert.doesNotMatch(invalid.text, /name="confirm_email"/);
    const email = 'tung@gmal.com';
    assert.equal((await c.post('/register', { ...d, email, confirm_email: 'tung@gail.com' })).status, 400);
    assert.equal((await c.post('/register', { ...d, email, confirm_email: email, phone: ' +84 912\t345 678 ' })).status, 302);
    assert.equal(db.q1('SELECT phone FROM users WHERE email=?', [email]).phone, '+84912345678');
  });
  it('đăng ký kiểm tra họ tên, mật khẩu, email trùng và giữ tên miền riêng', async () => {
    const c = new Client(), d = { full_name: ' Nguyễn   Minh-Tùng ', email: 'Tung+1@SV.UEH.EDU.VN', phone: '024 1234 5678', password: 'Matkhau1', password2: 'Matkhau1' };
    for (const [fields, message] of [
      [{ full_name: '  ' }, /nhập họ tên/], [{ full_name: 'Tùng123' }, /Họ tên cần/],
      [{ password: 'abcdefgh' }, /cả chữ và số/], [{ password2: '' }, /nhập lại mật khẩu/],
      [{ password2: 'Matkhau2' }, /không khớp/],
    ]) assert.match((await c.post('/register', { ...d, ...fields })).text, message);
    assert.equal((await c.post('/register', d)).status, 302);
    const email = d.email.toLowerCase();
    assert.equal(db.q1('SELECT full_name FROM users WHERE email=?', [email]).full_name, 'Nguyễn Minh-Tùng');
    await c.post('/logout');
    assert.match((await c.post('/register', { ...d, email })).text, /đã được đăng ký/);
  });
  it('đăng ký, xác minh email rồi mới đặt được; đặt lại mật khẩu', async () => {
    const c = new Client(), d = { full_name: 'Minh Tùng', email: 'moi@x.vn', phone: '0912345678', password: 'Matkhau123', password2: 'Matkhau123' };
    const rejected = await c.post('/register', { ...d, full_name: '<img src=x>' });
    assert.equal(rejected.status, 400);
    assert.match(rejected.text, /&lt;img src=x&gt;/);
    assert.equal((await c.post('/register', { ...d, password: 'ngan1' })).status, 400);
    assert.equal((await c.post('/register', d)).status, 302);
    assert.ok((await c.get('/me')).text.includes(d.full_name));
    assert.equal((await c.post('/book', form())).status, 200);
    const link = (re) => re.exec(db.q1("SELECT body FROM email_outbox WHERE to_email='moi@x.vn' ORDER BY id DESC").body)[0];
    await c.get(link(/\/verify\/\S+/));
    assert.match((await c.post('/book', form())).location, /^\/pay/);
    await c.post('/logout');
    await c.post('/forgot', { email: 'moi@x.vn' });
    const u = link(/\/reset\/\S+/);
    assert.equal((await c.post(u, { password: 'MatKhauMoi9', password2: 'MatKhauMoi9' })).location, '/login');
    assert.equal((await c.get(u)).location, '/forgot');
    assert.equal((await c.login('moi@x.vn', 'MatKhauMoi9')).location, '/me');
  });
});

describe('Hồ sơ F02', () => {
  async function submit(c, path, fields, message) {
    const r = await c.post(path, fields);
    assert.equal(r.location, '/me/profile');
    const page = await c.get(r.location);
    assert.equal(page.status, 200);
    const form = page.text.split('action="' + path + '"')[1].split('</form>')[0];
    const notices = page.text.match(/<div class="flash (?:error|success)"[^>]*>[^<]*<\/div>/g) || [];
    const matching = notices.filter(notice => notice.includes(message));
    assert.equal(matching.length, 1, message);
    assert.ok(form.includes(matching[0]));
  }

  it('chuẩn hóa hồ sơ, giữ email và chỉ ghi audit khi lưu thành công', async () => {
    const c = await Client.as('khach');
    const read = () => db.q1("SELECT id, full_name, phone, member_code FROM users WHERE email='khach@hubpass.local'");
    const before = read(), data = { full_name: ' Nguyễn   Minh-Tùng ', phone: '+84 912 345 678', email: 'other@example.com' };
    for (const [fields, message] of [[{ full_name: 'An1' }, 'Họ tên cần'], [{ phone: '  ' }, 'Vui lòng nhập số điện thoại'], [{ phone: '0112345678' }, 'không hợp lệ']])
      await submit(c, '/me/profile', { ...data, ...fields }, message);
    assert.deepEqual(read(), before);
    await submit(c, '/me/profile', data, 'Đã cập nhật hồ sơ.');
    assert.deepEqual({ ...read() }, { ...before, full_name: 'Nguyễn Minh-Tùng', phone: '+84912345678' });
    const logs = db.q("SELECT * FROM audit_logs WHERE action='auth.update_profile'");
    assert.equal(logs.length, 1);
    assert.equal(logs[0].actor_id, before.id);
    assert.equal(logs[0].after_json, null);
    assert.doesNotMatch((await c.get('/me/profile')).text, /Đã cập nhật hồ sơ/);
  });

  it('hiển thị trạng thái email và gửi lại xác minh qua form riêng', async () => {
    const c = await Client.as('khach');
    const page = (await c.get('/me/profile')).text;
    assert.match(page, /id="e"[^>]*readonly/);
    assert.doesNotMatch(page, /profile-resend/);
    db.x("UPDATE users SET email_verified=0 WHERE email='khach@hubpass.local'");
    assert.match((await c.get('/me/profile')).text, /form="profile-resend"/);
    const count = () => db.val("SELECT COUNT(*) FROM email_outbox WHERE to_email='khach@hubpass.local'");
    const before = count();
    await c.post('/resend-verification');
    assert.equal(count(), before + 1);
  });

  it('kiểm tra mật khẩu cũ, trùng, độ mạnh và xác nhận trước khi đổi', async () => {
    const c = await Client.as('khach'), old = 'HubPass@123', password = 'Newpass123';
    const data = { old, password, password2: password };
    const hash = () => db.val("SELECT password_hash FROM users WHERE email='khach@hubpass.local'");
    const before = hash();
    for (const [fields, message] of [[{ old: 'sai' }, 'hiện tại không đúng'], [{ password: old, password2: old }, 'phải khác'], [{ password: 'abc1' }, 'ít nhất 8'], [{ password2: 'sai' }, 'không khớp']])
      await submit(c, '/me/password', { ...data, ...fields }, message);
    assert.equal(hash(), before);
    await submit(c, '/me/password', data, 'Đã đổi mật khẩu.');
    await c.post('/logout');
    assert.equal((await c.login('khach', old)).status, 401);
    assert.equal((await c.login('khach', password)).location, '/me');
  });
});

describe('Quản trị', () => {
  it('mọi trang quản trị và nhân viên đều mở được', async () => {
    const c = await Client.as('admin'), E = Object.keys(require('../src/routes/catalog'));
    const pages = ['', '/bookings', '/combo-orders', '/users', '/users/4', '/users/new', '/payments', '/reconciliation', '/refunds', '/audit', '/settings', '/reports', '/outbox', '/reviews', ...E.flatMap((e) => [`/${e}`, `/${e}/new`])].map((p) => `/admin${p}`);
    for (const u of [...pages, '/staff', '/staff/walkin', '/staff/board', '/staff/fnb', '/staff/pos', '/staff/combos', '/staff/shift', '/staff/door']) assert.equal((await c.get(u)).status, 200, u);
  });
  it('tạo voucher, chặn mã trùng và thời gian sai', async () => {
    const c = await Client.as('admin'), v = { code: 'TEST50', type: 'PERCENT', value: '50', starts_at: '2026-01-01T00:00', ends_at: '2030-01-01T00:00', audience: 'ALL', applies_to: 'ALL', active: '1' };
    assert.equal((await c.post('/admin/vouchers/new', v)).status, 302);
    assert.match((await c.post('/admin/vouchers/new', v)).text, /trùng/);
    assert.match((await c.post('/admin/vouchers/new', { ...v, code: 'T51', ends_at: '2025-01-01T00:00' })).text, /sau thời điểm bắt đầu/);
    assert.equal(db.val("SELECT COUNT(*) FROM vouchers WHERE code LIKE 'T%'"), 1);
  });
  it('quản lý combo: thêm, sửa, ẩn, bán lại; đơn đã mua không đổi', async () => {
    const a = await Client.as('admin'), k = await Client.as('khach'), v = { name: 'Combo Thử', description: 'Mô tả', price: '55000', list_price: '80000', hours: '4', drink_name: 'Trà', drink_qty: '1', active: '1' };
    assert.equal((await a.post('/admin/combos/new', v)).location, '/admin/combos');
    const row = () => db.q1("SELECT * FROM combos WHERE name LIKE 'Combo Thử%'"), id = row().id, sold = async () => /Combo Thử/.test((await k.get('/combos')).text);
    assert.ok(await sold());
    for (const [bad, msg] of [[{}, /Đã có mục tên/], [{ name: 'COMBO THỬ' }, /Đã có mục tên/], [{ name: 'B', price: '0' }, /ngoài khoảng/], [{ name: 'B', list_price: '50000' }, /Giá mua lẻ không được thấp hơn/], [{ name: 'B', drink_name: '' }, /Vui lòng nhập/]]) {
      assert.match((await a.post('/admin/combos/new', { ...v, ...bad })).text, msg);
    }
    assert.equal(db.val('SELECT COUNT(*) FROM combos'), 6);
    await k.post('/combos/buy', { agree: '1', combo: id, date: day(1) });
    await a.post(`/admin/combos/${id}/edit`, { ...v, name: 'Combo Thử 2', price: '60000', hours: '6' });
    const o = db.q1('SELECT * FROM combo_orders');
    assert.deepEqual([row().price, row().hours, o.total_amount, o.hours], [60000, 6, 55000, 4]);
    await a.post(`/admin/combos/${id}/archive`);
    const html = (await a.get('/admin/combos')).text;
    assert.match(html, /1 đơn đã đặt vẫn dùng/);
    assert.match(html, /Đã ẩn<\/span>/);
    assert.ok(!(await sold()));
    await k.post('/combos/buy', { agree: '1', combo: id, date: day(1) });
    assert.equal(db.val('SELECT COUNT(*) FROM combo_orders'), 1);
    assert.equal((await k.get(`/me/combos/${o.code}`)).status, 200);
    assert.equal((await k.post(`/admin/combos/${id}/restore`)).status, 403);
    assert.equal(row().active, 0);
    await a.post(`/admin/combos/${id}/restore`);
    assert.ok(await sold());
    assert.equal((await a.post('/admin/vouchers/1/restore')).status, 404);
    assert.deepEqual(db.q("SELECT action FROM audit_logs WHERE entity='combos' ORDER BY id").map((r) => r.action), ['combos.create', 'combos.update', 'combos.archive', 'combos.restore']);
  });
  it('Dashboard tổng hợp đúng phòng, booking, khách, combo và chỉ đọc dữ liệu', async () => {
    const reports = require('../src/services/reports'), k = await Client.as('khach'), a = await Client.as('admin');
    const before = [reports.bookingSummary(), reports.customerSummary(), reports.comboSummary(), reports.roomSummary()];
    const today = day(0), b = await paidBooking(k, { date: today, start: '14:00' });
    const r = await k.post('/combos/buy', { agree: '1', combo: db.val('SELECT MIN(id) FROM combos'), date: today });
    await k.post(`/pay/${r.location.split('/').at(-1)}/simulate`, { mode: 'exact' });
    const [b1, u1, c1, r1] = [reports.bookingSummary(), reports.customerSummary(), reports.comboSummary(), reports.roomSummary()];
    assert.deepEqual([b1.total, b1.today, b1.online.at(-1), b1.walk_in.at(-1)], [before[0].total + 1, before[0].today + 1, before[0].online.at(-1) + 1, before[0].walk_in.at(-1)]);
    assert.equal(b1.statuses.reduce((s, x) => s + x.n, 0), b1.total);
    assert.equal(u1.tiers.reduce((s, x) => s + x.n, 0), u1.total);
    const from = day(-29), per = {};
    for (const o of ['bookings', 'combo_orders'].flatMap((t) => db.q(`SELECT o.user_id, o.status, date(o.created_at,'+7 hours') d FROM ${t} o JOIN users u ON u.id=o.user_id AND u.role='CUSTOMER'`))) {
      if (['CONFIRMED', 'IN_USE', 'COMPLETED'].includes(o.status)) (per[o.user_id] ??= []).push(o.d);
    }
    const buyers = Object.values(per).filter((ds) => ds.some((d) => d >= from));
    assert.deepEqual([u1.buyers, u1.returning], [buyers.length, buyers.filter((ds) => ds.length > 1).length]);
    assert.deepEqual([c1.today.sold, c1.waiting], [before[2].today.sold + 1, before[2].waiting + 1]);
    assert.deepEqual([r1.soon, r1.free, r1.total], [before[3].soon + 1, before[3].free - 1, before[3].total]);
    db.x("UPDATE bookings SET status='IN_USE' WHERE id=?", [b.id]);
    assert.deepEqual([reports.roomSummary().busy, reports.roomSummary().soon], [before[3].busy + 1, before[3].soon]);
    const dump = () => JSON.stringify(['bookings', 'combo_orders', 'payments', 'refunds', 'rooms', 'combos', 'audit_logs'].map((t) => db.q(`SELECT * FROM ${t}`))), x = dump();
    const html = (await a.get('/admin')).text;
    assert.equal(dump(), x);
    for (const s of ['Đơn chờ thanh toán', 'Loại phòng bán chạy', 'Đơn phòng theo kênh', 'Khách theo hạng thành viên', 'Suất combo 7 ngày tới', '/admin/backup']) assert.ok(html.includes(s), s);
    assert.equal((await k.get('/admin')).status, 403);
  });
  it('sidebar admin đủ chức năng, đánh dấu đúng trang; vai trò khác giữ thanh cũ', async () => {
    const a = await Client.as('admin'), html = (await a.get('/admin')).text, side = /<aside[\s\S]*<\/aside>/.exec(html)[0];
    const links = [...side.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(links.length, 30);
    assert.equal(new Set(links).size, 30);
    assert.equal([...side.matchAll(/<svg class="ico"[^>]*><(path|rect|circle)/g)].length, 31);
    for (const u of links) {
      const r = await a.get(u);
      assert.equal(r.status, 200, u);
      if (u !== '/admin/backup') assert.deepEqual([...r.text.matchAll(/<a href="([^"]+)" aria-current="page"><svg/g)].map((m) => m[1]), [u]);
    }
    assert.match((await a.get('/admin/combos/new')).text, /"\/admin\/combos" aria-current/);
    for (const u of ['/', '/rooms', '/menu']) {
      const t = (await a.get(u)).text;
      assert.ok(!t.includes('id="side"') && !t.includes('class="role-bar"'), u);
      assert.match(t, /href="\/admin">HubPass<\/a>/);
    }
    const l = (await (await Client.as('letan')).get('/staff')).text;
    assert.ok(l.includes('class="role-bar"') && !l.includes('id="side"'));
  });
  it('đổi cấu hình có kiểm tra và ghi nhật ký', async () => {
    const c = await Client.as('admin'), get = () => db.val("SELECT value FROM settings WHERE key='hold_minutes'");
    await c.post('/admin/settings', { hold_minutes: '15' });
    for (const bad of [{ hold_minutes: 'abc' }, { hold_minutes: '-5' }, { open_time: '25:99' }]) await c.post('/admin/settings', bad);
    assert.equal(get(), '15');
    assert.equal(db.val("SELECT COUNT(*) FROM audit_logs WHERE action='settings.update'"), 1);
  });
  it('xuất CSV và tải bản sao lưu', async () => {
    const c = await Client.as('admin'), csv = await c.get(`/admin/export/bookings.csv?from=2020-01-01&to=2030-01-01`);
    assert.deepEqual([...csv.buf.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.equal(csv.text.trim().split('\r\n').length, 1 + db.val('SELECT COUNT(*) FROM bookings'));
    assert.ok((await c.get('/admin/backup')).text.startsWith('SQLite format 3'));
  });
  it('mô phỏng thanh toán tắt được khi chạy thật', async () => {
    const c = await Client.as('khach'), r = await c.post('/book', form());
    config.DEV_SIMULATOR = false;
    try { assert.equal((await c.post(`${r.location}/simulate`)).status, 404); } finally { config.DEV_SIMULATOR = true; }
  });
});

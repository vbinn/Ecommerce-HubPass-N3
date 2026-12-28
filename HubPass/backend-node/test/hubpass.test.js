'use strict';
const { after, before, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const clock = require('../src/clock');
const config = require('../src/config');
const db = require('../src/db');
const py = require('../src/py');
const qr = require('../src/qr');
const { hashPassword, checkPassword } = require('../src/security');
const { Client, form, freshDb, goTo, paidBooking, start } = require('./helper');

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
    const { location } = await c.post(`/me/bookings/${b.code}/order`, { ['qty_' + item]: 1 });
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
    const c = await Client.as('khach'), r = await c.post('/combos/buy', { combo: '1', date: clock.localToday(), voucher: 'COMBO5K' });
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

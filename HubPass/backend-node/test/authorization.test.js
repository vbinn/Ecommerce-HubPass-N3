'use strict';
const { before, after, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const clock = require('../src/clock');
const { Client, start, freshDb, form, goTo } = require('./helper');
const payments = require('../src/services/payments');

let stop;
before(async () => { stop = await start(); });
after(() => stop());
beforeEach(freshDb);

// SQLite đếm cả thay đổi do trigger. Kiểm tra trước/sau từng request bị từ chối.
const writes = () => db.val('SELECT total_changes()');
async function denied(request, status, path) {
  const before = writes(), response = await request();
  assert.equal(response.status, status, path);
  if (status === 302) assert.match(response.location, /^\/login(?:\?|$)/, path);
  assert.equal(writes(), before, path);
}
const lock = { do: 'profile', role: 'CUSTOMER', full_name: 'Khách thử', status: 'LOCKED' };
const account = () => db.q1("SELECT * FROM users WHERE email='khach2@hubpass.local'");
const combo = () => ({ agree: '1', combo: '1', date: clock.localToday() });

describe('F03 – phân quyền', () => {
  for (const [role, login] of Object.entries({
    GUEST: null, CUSTOMER: 'khach', RECEPTION: 'letan', FNB_STAFF: 'fnb', ADMIN: 'admin',
  })) {
    const admin = role === 'ADMIN', front = admin || role === 'RECEPTION';
    const kitchen = admin || role === 'FNB_STAFF', counter = front || kitchen;
    const online = admin || role === 'CUSTOMER';
    const client = () => login ? Client.as(login) : new Client();
    const refused = login ? 403 : 302;

    it(role + ' – GET và menu', async () => {
      const c = await client();
      const paths = {
        '/admin': admin, '/admin/users': admin, '/admin/users/new': admin, '/admin/settings': admin,
        '/admin/refunds': admin, '/admin/reconciliation': admin, '/admin/audit': admin, '/admin/reports': admin,
        '/admin/backup': admin, '/admin/export/bookings.csv?from=2020-01-01&to=2030-01-01': admin,
        '/admin/bookings': front, '/staff': front, '/staff/walkin': front, '/staff/combos': front,
        '/staff/fnb': counter, '/staff/pos': counter, '/staff/shift': counter,
        ['/book?' + new URLSearchParams(form())]: online,
      };
      for (const [path, allowed] of Object.entries(paths)) {
        if (allowed) assert.equal((await c.get(path)).status, 200, path);
        else await denied(() => c.get(path), refused, path);
      }
      const html = (await c.get('/combos')).text;
      // menu nhân viên chỉ hiện trong khu vực /admin và /staff
      const home = admin ? '/admin' : role === 'RECEPTION' ? '/staff' : role === 'FNB_STAFF' ? '/staff/fnb' : '/combos';
      const header = (await c.get(home)).text.split('<main')[0];
      for (const [path, visible] of Object.entries({
        '/admin/users': admin, '/admin/settings': admin, '/admin/refunds': admin,
        '/staff': front, '/staff/walkin': front, '/staff/combos': front, '/staff/pos': counter,
        '/staff/fnb': counter, '/login': !login, '/me/bookings': role === 'CUSTOMER',
      })) assert.equal(header.includes('href="' + path + '"'), visible, path);
      assert.equal(html.includes('action="/combos/buy"'), online);
      const detail = await c.get('/rooms/' + form().room);
      assert.equal(detail.status, 200);
      assert.equal(detail.text.includes('<a id="go"'), online || !login);
      const rooms = await c.get('/rooms?' + new URLSearchParams(form()));
      assert.equal(rooms.status, 200);
      assert.equal(rooms.text.includes('href="/book?'), online || !login);
    });

    it(role + ' – POST và thay đổi dữ liệu', async () => {
      const c = await client();
      async function post(path, fields, allowed, check) {
        if (!allowed) return denied(() => c.post(path, fields), refused, path);
        assert.equal((await c.post(path, fields)).status, 302, path);
        assert.ok(check(), path);
      }
      const owner = await Client.as('khach2');
      const url = (await owner.post('/book', form())).location;
      const payment = () => payments.getByCode(url.split('/').pop());
      const refund = payments.createRefund('booking', payment().ref_id, 1000, 'Test F03', { userId: account().id });
      const food = db.insert('fnb_orders', { code: 'F03TEST', status: 'NEW', payment_status: 'PAID', created_at: clock.nowDb() });
      if (counter) {
        const queue = await c.get('/staff/fnb');
        assert.equal(queue.status, 200);
        for (const action of ['advance', 'cancel'])
          assert.equal(queue.text.includes('action="/staff/fnb/' + food + '/' + action + '"'), kitchen);
      }
      if (!kitchen) await denied(() => c.post('/staff/fnb/' + food + '/cancel'), refused, 'cancel');
      await post('/admin/users/new', { email: 'test-f03@example.com', full_name: 'Nhân viên', role: 'RECEPTION', password: 'TestPass123' }, admin,
        () => db.val("SELECT COUNT(*) FROM users WHERE email='test-f03@example.com' AND role='RECEPTION'"));
      await post('/admin/settings', { hold_minutes: '15' }, admin, () => db.val("SELECT value FROM settings WHERE key='hold_minutes'") === '15');
      await post('/admin/refunds/' + refund + '/done', { bank_ref: 'TEST' }, admin,
        () => db.val('SELECT status FROM refunds WHERE id=?', [refund]) === 'DONE');
      await post('/staff/shift', { do: 'open' }, counter, () => db.val('SELECT COUNT(*) FROM shifts WHERE closed_at IS NULL'));
      await post(url + '/cash', {}, front, () => payment().status === 'PAID' && payment().method === 'CASH');
      await post('/staff/walkin', { ...form({ start: '14:00' }), name: 'Khách thử', method: 'cash' }, front,
        () => db.val("SELECT COUNT(*) FROM bookings WHERE channel='WALK_IN' AND status='CONFIRMED'"));
      await post('/staff/combos/sell', { combo: '1', method: 'cash' }, front,
        () => db.val("SELECT COUNT(*) FROM combo_orders WHERE channel='WALK_IN' AND status='CONFIRMED'"));
      await post('/staff/pos', { qty_1: '1', method: 'cash' }, counter,
        () => db.val("SELECT COUNT(*) FROM fnb_orders WHERE channel='COUNTER' AND payment_status='PAID'"));
      await post('/staff/fnb/' + food + '/advance', {}, kitchen,
        () => db.val('SELECT status FROM fnb_orders WHERE id=?', [food]) === 'PREPARING');
      const userId = login ? db.val('SELECT id FROM users WHERE email=?', [login + '@hubpass.local']) : null;
      if (login) assert.ok(userId, role);
      const bookingCount = () => db.val('SELECT COUNT(*) FROM bookings WHERE user_id=?', [userId]);
      const before = bookingCount(), lastId = db.val('SELECT COALESCE(MAX(id), 0) FROM bookings');
      const book = () => c.post('/book', form({ start: '17:00' }));
      if (online) {
        const response = await book();
        assert.equal(response.status, 302);
        assert.equal(bookingCount(), before + 1);
        const created = db.q('SELECT id, user_id, channel FROM bookings WHERE id>?', [lastId]);
        assert.equal(created.length, 1);
        assert.equal(created[0].user_id, userId);
        assert.equal(created[0].channel, 'ONLINE');
        const payment = payments.activeFor('booking', created[0].id, 'BOOKING');
        assert.ok(payment?.code);
        assert.equal(response.location, '/pay/' + payment.code);
      } else {
        await denied(book, refused, '/book');
        assert.equal(bookingCount(), before);
      }
      await post('/combos/buy', combo(), online, () => db.val("SELECT COUNT(*) FROM combo_orders WHERE channel='ONLINE'"));
      if (!front) await owner.post(url + '/simulate', { mode: 'exact' });
      const b = db.q1('SELECT * FROM bookings WHERE id=?', [payment().ref_id]);
      assert.equal(b.status, 'CONFIRMED');
      goTo(clock.fromDb(b.start_at));
      const code = db.val('SELECT code FROM access_codes WHERE booking_id=?', [b.id]);
      await post('/staff/checkin', { code }, front, () => db.val('SELECT status FROM bookings WHERE id=?', [b.id]) === 'IN_USE');
      await post('/admin/users/' + account().id, lock, admin, () => account().status === 'LOCKED');
    });
  }

  it('IDOR – đơn phòng, combo, vé và thanh toán của khách khác', async () => {
    const owner = await Client.as('khach2'), other = await Client.as('khach');
    for (const [path, fields, list] of [['/book', form(), '/me/bookings'], ['/combos/buy', combo(), '/me/combos']]) {
      const pay = (await owner.post(path, fields)).location;
      const p = payments.getByCode(pay.split('/').pop());
      const code = db.val(path === '/book' ? 'SELECT code FROM bookings WHERE id=?' : 'SELECT code FROM combo_orders WHERE id=?', [p.ref_id]);
      const detail = list + '/' + code, api = '/api' + pay + '/status';
      assert.equal((await owner.get(detail)).status, 200);
      assert.equal((await owner.get(api)).json().status, 'PENDING');
      const ownerList = await owner.get(list), otherList = await other.get(list);
      assert.equal(ownerList.status, 200, list);
      assert.ok(ownerList.text.includes(code), list);
      assert.equal(otherList.status, 200, list);
      assert.ok(!otherList.text.includes(code), list);
      for (const route of [detail, pay, api, pay + '/success']) await denied(() => other.get(route), 404, route);
      for (const route of [detail + '/cancel', pay + '/simulate', pay + '/verify'])
        await denied(() => other.post(route), 404, route);
      await denied(() => other.post(pay + '/cash'), 403, pay);
      await owner.post(pay + '/simulate', { mode: 'exact' });
      assert.equal((await owner.get(api)).json().status, 'PAID');
      assert.match((await owner.get(pay + '/success')).text, /class="qr"/);
      for (const route of [detail, pay + '/success', api]) await denied(() => other.get(route), 404, route);
      if (path === '/book') {
        for (const [action, data] of Object.entries({ extend: { agree: '1', minutes: '60' }, reschedule: form({ start: '16:00' }),
          order: { agree: '1', qty_1: '1' }, review: { rating: '5' }, cancel: {} }))
          await denied(() => other.post(detail + '/' + action, data), 404, action);
      }
    }
  });

  it('Khóa đăng nhập F01 hết hạn sau 5 phút, trạng thái tài khoản vẫn ACTIVE', async () => {
    const c = new Client();
    const earliest = clock.toDb(clock.now().plus(5 * clock.MIN));
    for (let i = 0; i < 5; i++) await c.login('khach2', 'wrong');
    assert.equal(account().status, 'ACTIVE');
    assert.ok(account().locked_until >= earliest && account().locked_until <= clock.toDb(clock.now().plus(5 * clock.MIN)));
    assert.equal((await c.login('khach2')).status, 403);
    goTo(clock.fromDb(account().locked_until));
    assert.equal((await c.login('khach2')).status, 302);
    assert.equal((await c.get('/me')).status, 200);
  });

  it('LOCKED của Admin vô hiệu hóa phiên đang mở, không tự mở sau 5 phút', async () => {
    const c = await Client.as('khach2'), admin = await Client.as('admin');
    const pay = (await c.post('/book', form())).location;
    const token = await c.csrf(), cookie = c.cookie;
    await admin.post('/admin/users/' + account().id, lock);
    assert.equal(account().status, 'LOCKED');
    assert.equal(account().locked_until, null);
    await denied(() => c.req('POST', pay + '/simulate', { body: new URLSearchParams({ csrf_token: token }) }), 302, pay);
    c.cookie = cookie;
    await denied(() => c.get('/me'), 302, '/me');
    goTo(clock.now().plus(6 * clock.MIN));
    c.cookie = cookie;
    await denied(() => c.get('/api' + pay + '/status'), 404, 'API');
    assert.equal((await c.login('khach2')).status, 403);
  });
});

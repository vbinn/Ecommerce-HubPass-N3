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

  it('Loại bỏ giờ đã qua và thời lượng vượt giờ đóng cửa', async () => {
    const today = clock.localToday();
    goTo(clock.parseLocal(today, '18:42'));

    const c = new Client();
    const res = await c.get('/api/booking-options', {
      date: today
    });

    assert.equal(res.status, 200);

    assert.deepEqual(res.json().slots, [
      { start: '19:30', hours: [1, 2] },
      { start: '20:00', hours: [1, 2] },
      { start: '20:30', hours: [1] },
      { start: '21:00', hours: [1] }
    ]);
  });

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
  it('mua combo, nhận nước một lần, check-in/out', async () => {
    const c = await Client.as('khach'), r = await c.post('/combos/buy', { combo: '1', date: clock.localToday(), voucher: 'COMBO5K' });
    await c.post(`${r.location}/simulate`, { mode: 'exact' });
    const o = () => db.q1('SELECT * FROM combo_orders'), s = await Client.as('letan');
    assert.deepEqual([o().status, o().total_amount], ['CONFIRMED', 64000]);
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
  it('đăng ký, xác minh email rồi mới đặt được; đặt lại mật khẩu', async () => {
    const c = new Client(), d = { full_name: '<img src=x>', email: 'moi@x.vn', password: 'Matkhau123', password2: 'Matkhau123' };
    assert.equal((await c.post('/register', { ...d, password: 'ngan1' })).status, 400);
    assert.equal((await c.post('/register', d)).status, 302);
    assert.ok((await c.get('/me')).text.includes('&lt;img src=x&gt;'));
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

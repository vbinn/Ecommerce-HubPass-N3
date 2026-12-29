'use strict';
const { before, after, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { start, freshDb, Client, form, paidBooking, goTo } = require('./helper');
const db = require('../src/db');
const clock = require('../src/clock');
const jobs = require('../src/services/jobs');
const payments = require('../src/services/payments');
const notify = require('../src/services/notify');

let stop, c;
before(async () => { stop = await start(); });
after(() => stop());
beforeEach(async () => { freshDb(); c = await Client.as('khach'); });

const link = b => '/me/bookings/' + b.code;
const booking = id => db.q1('SELECT * FROM bookings WHERE id=?', [id]);
const reminders = b => db.q("SELECT * FROM notifications WHERE kind='REMINDER' AND link=? ORDER BY id", [link(b)]);
function checkAt(b, time, minutes, expected) {
  goTo(clock.fromDb(time).plus(-minutes * clock.MIN));
  jobs.runAll();
  jobs.runAll();
  assert.equal(reminders(b).length, expected, time + ' - ' + minutes);
}

describe('F32 – Thông báo và nhắc lịch', () => {
  it('VietQR chỉ xác nhận một lần cho chủ đơn khi đã nhận đủ tiền', async () => {
    const url = (await c.post('/book', form())).location;
    const p = payments.getByCode(url.split('/').pop()), b = booking(p.ref_id);
    const notices = () => db.q("SELECT * FROM notifications WHERE kind='BOOKING' AND link=?", [link(b)]);
    const data = { id: 801, code: p.code, transferType: 'in', transferAmount: p.amount - 1000 };
    assert.equal(notices().length, 0);
    assert.equal((await c.webhook(data, 'wrong')).status, 401);
    assert.equal(notices().length, 0);
    assert.equal((await c.webhook(data)).json().result, 'UNDERPAID');
    assert.equal(notices().length, 0);
    const rest = { ...data, id: 802, transferAmount: 1000 };
    assert.equal((await c.webhook(rest)).json().result, 'PAID');
    assert.equal((await c.webhook(rest)).json().result, 'DUPLICATE');
    const rows = notices();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_id, b.user_id);
    for (const text of [b.code, clock.fmtDt(b.start_at), 'Đã thanh toán ' + clock.vnd(p.amount)])
      assert.ok(rows[0].body.includes(text), text);
  });

  it('Combo đã trả tiền có thông báo dẫn đến đúng đơn', async () => {
    const url = (await c.post('/combos/buy', { agree: '1', combo: '1', date: clock.localToday() })).location;
    const p = payments.getByCode(url.split('/').pop());
    const order = db.q1('SELECT * FROM combo_orders WHERE id=?', [p.ref_id]);
    await c.post(url + '/simulate', { mode: 'exact' });
    const rows = db.q("SELECT * FROM notifications WHERE kind='COMBO' AND link=?", ['/me/combos/' + order.code]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_id, order.user_id);
    assert.ok(rows[0].body.includes(order.code));
    assert.ok(rows[0].body.includes(clock.fmtDayStr(order.use_date)));
  });

  it('Nhắc đúng 2 giờ và 15 phút, chạy lại không gửi trùng', async () => {
    const b = await paidBooking(c);
    for (const [minutes, count] of [[121, 0], [120, 1], [16, 1], [15, 2], [0, 2]])
      checkAt(b, b.start_at, minutes, count);
    for (const n of reminders(b)) {
      assert.equal(n.user_id, b.user_id);
      assert.ok(n.body.includes(b.code) && n.body.includes(clock.fmtDt(b.start_at)));
    }
    assert.equal(db.val('SELECT COUNT(*) FROM email_outbox WHERE subject=? AND body LIKE ?', [reminders(b)[0].title, '%' + b.code + '%']), 1);
  });

  it('Lần chạy đầu sát giờ chỉ gửi một lời nhắc', async () => {
    const b = await paidBooking(c);
    checkAt(b, b.start_at, 8, 1);
    assert.equal(booking(b.id).reminded_15m, 1);
    checkAt(b, b.end_at, 10, 1); // Chưa check-in.
  });

  it('Không nhắc đơn bị hủy, hết hạn, chưa trả đủ hoặc đã qua giờ bắt đầu', async () => {
    const b = await paidBooking(c);
    await c.post(link(b) + '/cancel');
    assert.equal(booking(b.id).status, 'CANCELLED_BY_CUSTOMER');
    const url = (await c.post('/book', form())).location;
    const p = payments.getByCode(url.split('/').pop()), hold = booking(p.ref_id);
    await c.webhook({ id: 803, code: p.code, transferType: 'in', transferAmount: 1000 });
    checkAt(hold, hold.start_at, 120, 0);
    assert.equal(booking(hold.id).status, 'EXPIRED');
    assert.equal(reminders(b).length, 0);
    assert.match(db.q1('SELECT body FROM notifications WHERE link=?', [link(hold)]).body, /chờ hoàn/);
    db.x("UPDATE bookings SET status='CONFIRMED', payment_status='UNDERPAID' WHERE id=?", [hold.id]);
    checkAt(hold, hold.start_at, 15, 0);
    db.x("UPDATE bookings SET payment_status='PAID' WHERE id=?", [hold.id]);
    checkAt(hold, hold.start_at, 0, 0);
  });

  it('Đổi lịch chỉ nhắc theo giờ mới', async () => {
    const b = await paidBooking(c);
    await c.post(link(b) + '/reschedule', form({ start: '11:00' }));
    const changed = booking(b.id);
    assert.equal(clock.fmtTime(changed.start_at), '11:00');
    checkAt(b, b.start_at, 120, 0);
    checkAt(b, changed.start_at, 120, 1);
    assert.ok(reminders(b)[0].body.includes(clock.fmtDt(changed.start_at)));
  });

  it('Nhắc cuối phiên trước 10 phút và nhắc lại theo giờ gia hạn đã trả tiền', async () => {
    const b = await paidBooking(c), staff = await Client.as('letan');
    goTo(clock.fromDb(b.start_at));
    const code = db.val('SELECT code FROM access_codes WHERE booking_id=?', [b.id]);
    await staff.post('/staff/checkin', { code });
    assert.equal(booking(b.id).status, 'IN_USE');
    checkAt(b, b.end_at, 11, 0);
    checkAt(b, b.end_at, 10, 1);
    const url = (await c.post(link(b) + '/extend', { agree: '1', minutes: '60' })).location;
    assert.match(url, /^\/pay\//);
    assert.equal(booking(b.id).end_at, b.end_at);
    await c.post(url + '/simulate', { mode: 'exact' });
    const end = booking(b.id).end_at;
    assert.equal(end, clock.toDb(clock.fromDb(b.end_at).plus(clock.HOUR)));
    checkAt(b, end, 11, 1);
    checkAt(b, end, 10, 2);
    assert.ok(reminders(b)[1].body.includes(clock.fmtDt(end)));
  });

  it('Phụ phí quá giờ chỉ được thông báo sau khi thu tiền', async () => {
    const b = await paidBooking(c), staff = await Client.as('letan');
    goTo(clock.fromDb(b.start_at));
    await staff.post('/staff/booking/' + b.code + '/checkin');
    goTo(clock.fromDb(b.end_at).plus(clock.HOUR));
    await staff.post('/staff/booking/' + b.code + '/checkout');
    const p = payments.activeFor('booking', b.id, 'SURCHARGE');
    const notices = () => db.q("SELECT * FROM notifications WHERE kind='PAYMENT' AND link=?", [link(b)]);
    assert.equal(notices().length, 0);
    await staff.post('/staff/shift', { do: 'open' });
    await staff.post('/pay/' + p.code + '/cash');
    const rows = notices();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_id, b.user_id);
    assert.ok(rows[0].body.includes(clock.vnd(p.amount)));
  });

  it('Chuông, danh sách và đánh dấu đọc chỉ áp dụng cho tài khoản hiện tại', async () => {
    const other = await Client.as('khach2'), path = '/me/notifications';
    db.x('DELETE FROM notifications');
    const page = async client => {
      const r = await client.get(path);
      assert.equal(r.status, 200);
      return r.text;
    };
    assert.match(await page(c), /Chưa có thông báo/);
    const b = await paidBooking(c);
    const id = db.val('SELECT id FROM notifications WHERE link=?', [link(b)]);
    const go = path + '/' + id + '/go';
    notify.notifyUser(b.user_id, 'BOOKING', 'Thông báo thứ hai');
    assert.match(await page(c), /Thông báo, 2 chưa đọc/);
    assert.ok(!(await page(other)).includes(b.code));
    assert.equal((await other.get(go)).status, 404);
    assert.equal((await other.post(path + '/read-all')).status, 302);
    assert.equal(db.val('SELECT COUNT(*) FROM notifications WHERE user_id=? AND read_at IS NULL', [b.user_id]), 2);
    assert.equal((await c.get(go)).location, link(b));
    const html = await page(c);
    assert.match(html, /Thông báo, 1 chưa đọc/);
    assert.match(html, /Đã đọc/);
    assert.match(html, /Chưa đọc/);
    assert.equal((await c.post(path + '/read-all')).location, path);
    assert.doesNotMatch(await page(c), /Thông báo, \d+ chưa đọc|Chưa đọc|Đánh dấu đã đọc tất cả/);
    assert.equal(db.val('SELECT COUNT(*) FROM notifications WHERE user_id=? AND read_at IS NULL', [b.user_id]), 0);
  });
});

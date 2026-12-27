'use strict';
const { after, before, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const { Client, form, freshDb, start } = require('./helper');

describe('F14 - Sinh mã xác thực cho booking', () => {
  let stop;
  before(async () => { stop = await start(); });
  after(() => stop?.());
  beforeEach(freshDb);

  it('SA01 - Booking chưa thanh toán không có mã truy cập', async () => {
    const client = await Client.as('khach');
    const response = await client.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const paymentCode = response.location.split('/').at(-1);
    const booking = db.q1(
      `SELECT b.id, b.status, b.payment_status
       FROM bookings b JOIN payments p ON p.ref_id = b.id
       WHERE p.code = ? AND p.ref_type = 'booking' AND p.purpose = 'BOOKING'`,
      [paymentCode]
    );
    assert.ok(booking, 'Phải tìm thấy booking vừa tạo');
    assert.equal(booking.status, 'PENDING_PAYMENT');
    assert.equal(booking.payment_status, 'UNPAID');

    const count = db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id = ?', [booking.id]);
    assert.equal(count, 0, 'Booking chưa thanh toán không được cấp mã truy cập');
  });

  it('SA02 - Thanh toán thiếu 1 đồng không được cấp mã truy cập', async () => {
    const client = await Client.as('khach');
    const response = await client.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const payment = db.q1(
      `SELECT id, code, ref_id, amount FROM payments
       WHERE code = ? AND ref_type = 'booking' AND purpose = 'BOOKING'`,
      [response.location.split('/').at(-1)]
    );
    assert.ok(payment && payment.amount > 1, 'Khoản thanh toán phải lớn hơn 1 đồng');

    const webhook = await client.webhook({
      id: 14002, transferType: 'in', transferAmount: payment.amount - 1, code: payment.code
    });
    assert.equal(webhook.status, 200);
    assert.equal(webhook.json().result, 'UNDERPAID');

    const booking = db.q1('SELECT status, payment_status FROM bookings WHERE id = ?', [payment.ref_id]);
    assert.equal(booking.status, 'PENDING_PAYMENT');
    assert.equal(booking.payment_status, 'UNDERPAID');
    assert.equal(db.val('SELECT status FROM payments WHERE id = ?', [payment.id]), 'UNDERPAID');

    const count = db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id = ?', [payment.ref_id]);
    assert.equal(count, 0, 'Booking thanh toán thiếu không được cấp mã truy cập');
  });

  it('SA03 - Thanh toán đủ được cấp đúng một mã ACTIVE', async () => {
    const client = await Client.as('khach');
    const response = await client.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const payment = db.q1(
      `SELECT code, ref_id, amount FROM payments
       WHERE code = ? AND ref_type = 'booking' AND purpose = 'BOOKING'`,
      [response.location.split('/').at(-1)]
    );
    assert.ok(payment && payment.amount > 0, 'Khoản thanh toán phải lớn hơn 0 đồng');

    const webhook = await client.webhook({
      id: 14003, transferType: 'in', transferAmount: payment.amount, code: payment.code
    });
    assert.equal(webhook.status, 200);
    assert.equal(webhook.json().result, 'PAID');

    const booking = db.q1('SELECT status, payment_status FROM bookings WHERE id = ?', [payment.ref_id]);
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');

    const codes = db.q('SELECT code, status FROM access_codes WHERE booking_id = ?', [payment.ref_id]);
    assert.equal(codes.length, 1, 'Booking thanh toán đủ phải được cấp đúng một mã');
    assert.equal(codes[0].status, 'ACTIVE');
    assert.match(codes[0].code, /^[A-HJ-NP-Z2-9]{8}$/);
  });

  it('SA04 - Webhook gửi lặp không cấp thêm mã hoặc cộng tiền hai lần', async () => {
    const client = await Client.as('khach');
    const response = await client.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const payment = db.q1(
      `SELECT id, code, ref_id, amount FROM payments
       WHERE code = ? AND ref_type = 'booking' AND purpose = 'BOOKING'`,
      [response.location.split('/').at(-1)]
    );
    assert.ok(payment && payment.amount > 0, 'Khoản thanh toán phải lớn hơn 0 đồng');

    const payload = {
      id: 14004, transferType: 'in', transferAmount: payment.amount, code: payment.code
    };
    const readCodes = () => db.q(
      'SELECT id, code, status FROM access_codes WHERE booking_id = ?', [payment.ref_id]
    );
    function assertPaidOnce() {
      assert.equal(db.val('SELECT paid_amount FROM payments WHERE id = ?', [payment.id]), payment.amount);
      assert.equal(db.val('SELECT paid_amount FROM bookings WHERE id = ?', [payment.ref_id]), payment.amount);
    }

    const first = await client.webhook(payload);
    assert.equal(first.status, 200);
    assert.equal(first.json().result, 'PAID');
    const originalCodes = readCodes();
    assert.equal(originalCodes.length, 1);
    assert.equal(originalCodes[0].status, 'ACTIVE');
    assertPaidOnce();

    const repeated = await client.webhook(payload);
    assert.equal(repeated.status, 200);
    assert.equal(repeated.json().result, 'DUPLICATE');
    const currentCodes = readCodes();
    assert.equal(currentCodes.length, 1);
    assert.deepEqual(currentCodes, originalCodes, 'ID, nội dung và trạng thái mã phải giữ nguyên');
    assertPaidOnce();
  });
});

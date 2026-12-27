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
});

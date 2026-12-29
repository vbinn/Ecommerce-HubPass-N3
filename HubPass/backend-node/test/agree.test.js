'use strict';
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helper');
const db = require('../src/db');

test('không tick đồng ý điều khoản thì không tạo đơn', async () => {
  const stop = await h.start();
  try {
    const c = await h.Client.as('khach'), count = () => db.val('SELECT COUNT(*) FROM bookings');
    const before = count(), data = h.form();
    delete data.agree;
    await c.post('/book', data);
    assert.strictEqual(count(), before);
    assert.match((await c.post('/book', h.form())).location, /^\/pay/);
  } finally { stop(); }
});

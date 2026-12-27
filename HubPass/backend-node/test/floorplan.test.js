'use strict';
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helper');
const db = require('../src/db');

test('sơ đồ: đủ phòng 2 tầng, trang phòng và đơn đã trả tiền có đường đi', async () => {
  const stop = await h.start();
  try {
    const c = await h.Client.as('khach');
    for (const f of [1, 2]) {
      const t = (await c.get(`/floor?floor=${f}`)).text;
      assert.strictEqual(t.split('class="rm ').length - 1, db.val('SELECT COUNT(*) FROM rooms WHERE floor=?', [f]));
    }
    const room = h.room();
    assert.ok((await c.get(`/rooms/${room.id}`)).text.includes('class="route"'));
    const b = await h.paidBooking(c);
    const t = (await c.get(`/me/bookings/${b.code}`)).text;
    assert.ok(t.includes('Hướng dẫn tự check-in') && t.includes('class="route"'));
  } finally { stop(); }
});

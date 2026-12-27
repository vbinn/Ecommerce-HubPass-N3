'use strict';
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helper');
const db = require('../src/db');
const clock = require('../src/clock');
const seats = require('../src/services/seats');
const bookings = require('../src/services/bookings');

test('đặt ghế: không trùng ghế, tự xếp ghế, chọn trên web', async () => {
  const stop = await h.start();
  try {
    const hall = db.q1("SELECT r.* FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE t.booking_mode='SEAT'");
    const day = clock.localDateStr(clock.now().plus(2 * clock.DAY));
    const c = await h.Client.as('khach');
    const q = `room=${hall.id}&date=${day}&start=10:00&hours=1&scope=SEATS`;
    const map = (await c.get(`/book?${q}`)).text;
    assert.ok(map.includes('name="s_A1"') && map.includes('name="s_J10"'));
    assert.ok((await c.get(`/book?${q}&s_A1=on&s_A2=on`)).text.includes('A1, A2'));
    const res = await c.post('/book', { room: hall.id, date: day, start: '10:00', hours: 1, scope: 'SEATS', agree: '1', s_A1: '1', s_A2: '1' });
    assert.strictEqual(res.status, 302);
    const b = db.q1('SELECT * FROM bookings ORDER BY id DESC LIMIT 1');
    assert.deepStrictEqual(seats.of(b.id), ['A1', 'A2']);
    assert.strictEqual(b.seats, 2);

    const s = require('../src/routes/helpers').parseRange(day, '10:00', '1')[0];
    const make = (list, n = 1) => bookings.createHold(hall, s, s.plus(clock.HOUR), { scope: 'SEATS', seats: n, seatList: list, customerName: 'Thử' });
    assert.throws(() => make(['A2']), /đã có người/);
    assert.deepStrictEqual(seats.of(make([], 2).id), ['A3', 'A4']);
  } finally { stop(); }
});

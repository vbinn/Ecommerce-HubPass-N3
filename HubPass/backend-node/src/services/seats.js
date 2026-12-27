'use strict';
/** Ghế của khu học chung: 10 bàn (A–J), mỗi bàn 10 ghế. Ghế bận được suy ra từ các đơn còn hiệu lực. */
const db = require('../db');
const { BusinessError, ConflictError } = require('./common');
const availability = () => require('./availability'); // nạp trễ để tránh vòng lặp require

const TABLES = 'ABCDEFGHIJ'.split('');
const ALL = TABLES.flatMap((t) => Array.from({ length: 10 }, (_, i) => `${t}${i + 1}`));
const MAX_PER_BOOKING = 10;

const of = (bookingId) => db.q('SELECT seat FROM booking_seats WHERE booking_id=?', [bookingId])
  .map((r) => r.seat).sort((a, b) => ALL.indexOf(a) - ALL.indexOf(b));

/** Tập ghế đã có người trong khung giờ. */
const taken = (roomId, start, end, excludeId = null) => {
  const set = new Set();
  for (const b of availability().overlapping(roomId, start, end, 0, excludeId)) {
    if (b.scope === 'WHOLE') ALL.forEach((s) => set.add(s));
    else of(b.id).forEach((s) => set.add(s));
  }
  return set;
};

const ensureFree = (roomId, start, end, list, excludeId = null) => {
  const busy = taken(roomId, start, end, excludeId), bad = list.filter((s) => busy.has(s));
  if (bad.length) throw new ConflictError(`Ghế ${bad.join(', ')} đã có người trong khung giờ này.`);
};

/** Ghi ghế cho đơn (gọi trong db.tx). Không chọn ghế thì hệ thống tự xếp `count` ghế trống. */
const assign = (bookingId, roomId, start, end, list, count) => {
  let picks = [...new Set(list)];
  if (picks.some((s) => !ALL.includes(s))) throw new BusinessError('Mã ghế không hợp lệ (A1 đến J10).');
  if (picks.length) ensureFree(roomId, start, end, picks, bookingId);
  else {
    const busy = taken(roomId, start, end, bookingId);
    picks = ALL.filter((s) => !busy.has(s)).slice(0, count);
  }
  picks.forEach((seat) => db.insert('booking_seats', { booking_id: bookingId, seat }));
};

module.exports = { TABLES, ALL, MAX_PER_BOOKING, of, taken, ensureFree, assign };

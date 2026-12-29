'use strict';
/** API JSON nhỏ phục vụ giao diện: báo giá, lịch trống, trạng thái thanh toán, thiết bị cửa IoT mô phỏng. */
const clock = require('../clock');
const db = require('../db');
const { abort, json } = require('../http');
const { STAFF_ROLES } = require('../security');
const access = require('../services/access');
const availability = require('../services/availability');
const payments = require('../services/payments');
const pricing = require('../services/pricing');
const combos = require('../services/combos');
const seatMap = require('../services/seats');
const { BusinessError, REF_TABLE } = require('../services/common');
const { DATE_RE, getRoom, intArg, parseRange, scopeFor } = require('./helpers');

const orError = (fn, onError) => { try { return fn(); } catch (e) { if (e instanceof BusinessError) return onError(e.message); throw e; } };

const quote = (c) => orError(() => {
  const a = c.args, room = getRoom(intArg(a, 'room')), [start, end] = parseRange(a.get('date'), a.get('start'), a.get('hours')), [scope, seats] = scopeFor(room, a);
  availability.validateWindow(start, end);
  availability.checkAvailable(room, start, end, scope, seats);
  if (scope === 'SEATS') seatMap.assign(room, start, end, seats, seatMap.parse(a.get('seat_codes')));
  const { voucher, ...q } = pricing.quote(room, start, end, scope, seats, c.user, (a.get('voucher') || '').trim() || null);
  return json({ ok: true, ...q });
}, (error) => json({ ok: false, error }));

function timeline(c) {
  const room = getRoom(+c.params.id), day = c.args.get('date') || clock.localToday();
  if (!DATE_RE.test(day)) abort(400);
  return json({ slots: availability.timeline(room, day), closed: availability.closedReason(day) });
}

/** Sơ đồ ghế khu học chung. Có start: ghế bận trong khung giờ đó; không có start: ghế cho combo cả ngày. Không lộ ai đang giữ ghế. */
const seats = (c) => orError(() => {
  const a = c.args, room = getRoom(+c.params.id);
  if (room.booking_mode !== 'SEAT') abort(404);
  const hourly = !!a.get('start'), range = parseRange(a.get('date'), a.get('start') || '00:00', a.get('hours'));
  const [start, end] = hourly ? range : seatMap.comboWindow(a.get('date'));
  return json({ ok: true, tables: seatMap.layout(room), taken: [...seatMap.taken(room, start, end).codes], left: seatMap.freeCount(room, start, end) });
}, (error) => json({ ok: false, error }));

function payStatus(c) {
  const p = payments.getByCode(c.params.code), u = c.user;
  if (!p) abort(404);
  const ref = db.q1(`SELECT user_id, code FROM ${REF_TABLE[p.ref_type]} WHERE id=?`, [p.ref_id]);
  const staff = STAFF_ROLES.includes(u?.role), owner = u && ref?.user_id === u.id;
  if (!staff && !owner) abort(404);
  const next = staff && !owner
    ? { booking: `/staff/booking/${ref.code}`, combo_order: '/staff/combos', fnb_order: '/staff/fnb' }
    : { booking: `/me/bookings/${ref.code}`, combo_order: `/me/combos/${ref.code}`, fnb_order: '/me/bookings' };
  const showTicket = owner && p.status === 'PAID' && ['BOOKING', 'COMBO'].includes(p.purpose);
  return json({ status: p.status, paid_amount: p.paid_amount, amount: p.amount, next: showTicket ? `/pay/${p.code}/success` : next[p.ref_type] });
}

function iotOpen(c) {
  const data = c.json || {}, dev = access.deviceByKey(data.device_key);
  if (!dev) return json({ ok: false, message: 'Thiết bị không hợp lệ' }, 401);
  return orError(() => json(access.iotOpen(dev, data.code)), (message) => json({ ok: false, message }));
}

module.exports = (r) => {
  r.get('/api/quote', quote);
  r.get('/api/rooms/:id(\\d+)/timeline', timeline);
  r.get('/api/rooms/:id(\\d+)/seats', seats);
  r.get('/api/pay/:code/status', payStatus);
  r.post('/api/iot/open', iotOpen);
};

'use strict';
/** Khu vực nhân viên: lễ tân (check-in/out, khách vãng lai, vắng mặt, cấp lại mã), F&B, ca làm việc, cửa IoT mô phỏng. */
const clock = require('../clock');
const db = require('../db');
const { flash } = require('../context');
const { abort, redirect, render } = require('../http');
const { cut } = require('../py');
const { requireRoles } = require('../security');
const access = require('../services/access');
const audit = require('../services/audit');
const bookings = require('../services/bookings');
const combos = require('../services/combos');
const fnb = require('../services/fnb');
const jobs = require('../services/jobs');
const payments = require('../services/payments');
const seatMap = require('../services/seats');
const settings = require('../services/settings');
const shifts = require('../services/shifts');
const { BusinessError } = require('../services/common');
const { getRoom, guard, intArg, parseRange, qtyLines, scopeFor } = require('./helpers');

const front = requireRoles('RECEPTION', 'ADMIN');
const kitchen = requireRoles('FNB_STAFF', 'RECEPTION', 'ADMIN');
const BK = 'SELECT b.*, r.name AS room_name FROM bookings b JOIN rooms r ON r.id=b.room_id';
const shiftOf = (c) => shifts.current(c.user.id);

function dashboard(c) {
  jobs.expirePending();
  const now = clock.now(), q = c.args.get('q', '').trim(), like = `%${q}%`, code = q.toUpperCase();
  const found = q ? {
    bookings: db.q(`${BK} WHERE b.code=? OR b.customer_name LIKE ? OR b.customer_phone LIKE ? ORDER BY b.start_at DESC LIMIT 20`, [code, like, like]),
    combos: db.q('SELECT o.*, c.name AS combo_name FROM combo_orders o JOIN combos c ON c.id=o.combo_id WHERE o.code=? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? '
      + 'ORDER BY o.id DESC LIMIT 10', [code, like, like]),
    users: db.q("SELECT * FROM users WHERE role='CUSTOMER' AND (member_code=? OR phone LIKE ? OR full_name LIKE ? OR email LIKE ?) LIMIT 10", [code, like, like, like]),
  } : null;
  const unpaid = db.q(`${BK} WHERE b.surcharge_amount>0 AND b.surcharge_paid=0 ORDER BY b.checkout_at DESC`);
  return render('staff/dashboard.html', {
    q, found, unpaid_sur: unpaid, sur_codes: Object.fromEntries(unpaid.map((b) => [b.id, payments.activeFor('booking', b.id, 'SURCHARGE')?.code ?? null])),
    arrivals: db.q(`${BK} WHERE b.status='CONFIRMED' AND b.start_at<=? AND b.end_at>? ORDER BY b.start_at`, [clock.toDb(now.plus(3 * clock.HOUR)), clock.toDb(now)]),
    in_use: db.q(`${BK} WHERE b.status='IN_USE' ORDER BY b.end_at`), hall: access.hallStatus(), now, grace: settings.getInt('noshow_grace_minutes'), shift: shiftOf(c),
    today_combos: db.val("SELECT COUNT(*) FROM combo_orders WHERE use_date=? AND status IN ('CONFIRMED','IN_USE')", [clock.localToday()], 0),
  });
}

const checkin = (c) => guard(() => {
  const res = access.checkIn(c.form.get('code', ''), c.user, null, intArg(c.form, 'people', 0) || null);
  flash(`Check-in thành công: ${res.name} – ${res.room}.`, 'success');
  return redirect(res.kind === 'booking' ? `/staff/booking/${res.code}` : '/staff/combos');
}, () => redirect('/staff'));

function getBooking(c) {
  const b = bookings.getByCode(c.params.code);
  if (!b) abort(404);
  return b;
}
function booking(c) {
  const b = getBooking(c), d = bookings.detail(b), [pct, refund] = bookings.refundPreview(b), [fee, over] = b.status === 'IN_USE' ? access.overtimeFee(b) : [0, 0];
  const grace = settings.getInt('noshow_grace_minutes'), now = clock.now();
  return render('staff/booking.html', { b, d, pct, refund, fee, over, pend: d.payments.find((p) => ['PENDING', 'UNDERPAID'].includes(p.status)) ?? null,
    reissue_reasons: access.bookingReissueReasons,
    step: settings.getInt('slot_minutes'), now, grace, can_noshow: now >= clock.fromDb(b.start_at).plus(grace * clock.MIN), shift: shiftOf(c) });
}

/** Mỗi hành động nhận (c, b); trả về đường dẫn nếu cần chuyển đi nơi khác. */
const BOOKING_ACTIONS = {
  checkin(c, b) {
    const ac = access.activeCode('booking', b.id);
    if (!ac) throw new BusinessError('Đơn chưa có mã hợp lệ (chưa thanh toán hoặc đã hủy).');
    access.checkIn(ac.code, c.user, null, intArg(c.form, 'people', 0) || null);
    flash('Check-in thành công.', 'success');
  },
  checkout(c, b) {
    const res = access.checkOut(b.id, c.user);
    if (res.fee) flash(`Quá giờ ${res.over} phút: phụ phí ${clock.vnd(res.fee)}. Hãy thu phụ phí bên dưới.`, 'warn');
    else flash('Check-out thành công.', 'success');
  },
  noshow(c, b) { bookings.markNoShow(b, c.user); flash('Đã đánh dấu vắng mặt.', 'success'); },
  reissue(c, b) {
    const code = access.reissue('booking', b.id, c.user, c.form.get('reason', ''), {
      name: c.form.get('verify_name', ''), phone: c.form.get('verify_phone', '')
    });
    flash(`Đã cấp mã mới: ${code}. Mã cũ đã bị thu hồi.`, 'success');
  },
  extend(c, b) {
    const cash = c.form.get('method') === 'cash', p = bookings.extend(b, intArg(c.form, 'minutes', 0), c.user, cash);
    if (!cash) return `/pay/${p.code}`;
    flash('Đã gia hạn và thu tiền mặt.', 'success');
  },
  cancel(c, b) {
    const facility = c.form.get('facility') === '1';
    if (facility && c.user.role !== 'ADMIN') abort(403);
    const refund = bookings.cancel(b, c.user, facility, cut(c.form.get('reason', '').trim(), 200) || (facility ? 'Cơ sở hủy' : 'Hủy theo yêu cầu khách'));
    flash(`Đã hủy đơn. Hoàn tiền: ${clock.vnd(refund)}.`, 'success');
  },
  paycash(c, b) {
    const p = payments.activeFor('booking', b.id);
    if (!p) throw new BusinessError('Không có khoản chờ thu.');
    payments.payCash(p, c.user, shifts.requireOpen(c.user));
    flash('Đã ghi nhận thu tiền mặt.', 'success');
  },
};
function bookingAction(c) {
  const b = getBooking(c), fn = Object.hasOwn(BOOKING_ACTIONS, c.params.action) ? BOOKING_ACTIONS[c.params.action] : abort(404);
  return redirect(guard(() => fn(c, b), () => null) || `/staff/booking/${c.params.code}`);
}

function walkin(c) {
  const f = c.form;
  if (c.method === 'POST') {
    const done = guard(() => {
      const room = getRoom(intArg(f, 'room')), [start, end] = parseRange(f.get('date'), f.get('start'), f.get('hours')), [scope, seats] = scopeFor(room, f);
      const people = scope === 'SEATS' ? seats : intArg(f, 'people', 1, 1, room.capacity), cash = f.get('method', 'cash') === 'cash';
      const b = bookings.createHold(room, start, end, { scope, seats, people, seatCodes: scope === 'SEATS' ? seatMap.parse(f.get('seat_codes')) : [], voucherCode: f.get('voucher', '').trim() || null, channel: 'WALK_IN', staff: c.user,
        customerName: f.get('name', '').trim(), customerPhone: f.get('phone', '').trim() || null, payCash: cash });
      if (!cash) return redirect(`/pay/${payments.activeFor('booking', b.id).code}`);
      if (f.get('checkin_now')) {
        try { access.checkIn(access.activeCode('booking', b.id).code, c.user, null, people); flash('Đã thu tiền mặt và check-in.', 'success'); }
        catch (e) { if (!(e instanceof BusinessError)) throw e; flash(`Đã thu tiền nhưng chưa check-in được: ${e.message}`, 'warn'); }
      } else flash('Đã tạo đơn và thu tiền mặt.', 'success');
      return redirect(`/staff/booking/${b.code}`);
    }, () => null);
    if (done) return done;
  }
  const step = settings.getInt('slot_minutes'), l = clock.localNow();
  return render('staff/walkin.html', { f, hall_id: access.hallRoom()?.id, shift: shiftOf(c), now_l: new clock.Dt(Math.floor(l / clock.MIN) * clock.MIN - (l.minute % step) * clock.MIN),
    rooms: db.q("SELECT r.*, t.name AS type_name, t.booking_mode, t.price_per_hour FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.status='ACTIVE' ORDER BY r.capacity, r.name") });
}

function board() {
  const now = clock.now(), nowS = clock.toDb(now);
  const rows = db.q("SELECT r.*, t.name AS type_name, t.booking_mode FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.status!='HIDDEN' ORDER BY r.floor, r.capacity DESC, r.name").map((room) => ({
    room,
    cur: room.booking_mode === 'EXCLUSIVE' ? db.q1("SELECT * FROM bookings WHERE room_id=? AND status='IN_USE' ORDER BY id DESC LIMIT 1", [room.id]) : null,
    nxt: db.q1("SELECT * FROM bookings WHERE room_id=? AND status IN ('CONFIRMED','PENDING_PAYMENT') AND end_at>? AND (status='CONFIRMED' OR expires_at>?) ORDER BY start_at LIMIT 1", [room.id, nowS, nowS]),
  }));
  return render('staff/board.html', { rows, hall: access.hallStatus(), now });
}

// ---------- F&B ----------
function fnbQueue() {
  jobs.expirePending();
  return render('staff/fnb.html', { queue: fnb.queue(), items_of: fnb.itemsOf, recent: db.q("SELECT * FROM fnb_orders WHERE status IN ('SERVED','CANCELLED') ORDER BY id DESC LIMIT 10"),
    pending_qr: db.q("SELECT o.*, p.code AS pay_code FROM fnb_orders o JOIN payments p ON p.ref_type='fnb_order' AND p.ref_id=o.id WHERE o.status='PENDING_PAYMENT' AND o.channel='COUNTER' ORDER BY o.id DESC") });
}
function fnbAction(c) {
  const id = +c.params.id;
  return guard(() => {
    if (c.params.action === 'advance') fnb.advance(id, c.user);
    else if (c.params.action === 'cancel') { fnb.cancel(id, c.user, cut(c.form.get('reason', 'Nhân viên hủy'), 100)); flash('Đã hủy đơn.', 'success'); }
    else abort(404);
    return redirect('/staff/fnb');
  }, () => redirect('/staff/fnb'));
}
function pos(c) {
  if (c.method === 'POST') {
    const f = c.form, cash = f.get('method') === 'cash';
    const done = guard(() => {
      const pid = fnb.posSale(c.user, qtyLines(f), cash ? 'CASH' : 'QR', cut(f.get('location', '').trim(), 80) || null, cut(f.get('name', '').trim(), 60) || null);
      if (!cash) return redirect(`/pay/${payments.get(pid).code}`);
      flash('Đã thu tiền mặt và tạo đơn.', 'success');
      return redirect('/staff/pos');
    }, () => null);
    if (done) return done;
  }
  return render('staff/pos.html', { items: fnb.menu(), shift: shiftOf(c) });
}

// ---------- combo tại quầy ----------
function combosToday(c) {
  const day = clock.localToday();
  return render('staff/combos.html', { combos: combos.activeCombos(), status: combos.dayStatus(day), hall: access.hallStatus(), shift: shiftOf(c), day,
    rows: db.q("SELECT o.*, c.name AS combo_name, c.drink_name FROM combo_orders o JOIN combos c ON c.id=o.combo_id WHERE o.use_date=? AND o.status IN ('CONFIRMED','IN_USE','COMPLETED','PENDING_PAYMENT') "
      + "AND NOT (o.status='PENDING_PAYMENT' AND o.expires_at<=?) ORDER BY o.status, o.id", [day, clock.nowDb()]).map(combos.withEnd) });
}
function comboAction(c) {
  const id = +c.params.id;
  if (!db.q1('SELECT 1 FROM combo_orders WHERE id=?', [id])) abort(404);
  guard(() => {
    if (c.params.action === 'checkin') {
      const ac = access.activeCode('combo', id);
      if (!ac) throw new BusinessError('Combo chưa có mã hợp lệ.');
      access.checkIn(ac.code, c.user);
      flash('Check-in combo thành công.', 'success');
    } else if (c.params.action === 'claim') { combos.claimDrink(id, c.user); flash('Đã ghi nhận phát đồ uống.', 'success'); }
    else if (c.params.action === 'checkout') { access.checkOutCombo(id, c.user); flash('Đã check-out combo.', 'success'); }
    else abort(404);
  }, () => {});
  return redirect('/staff/combos');
}
const comboSell = (c) => guard(() => {
  const f = c.form, cash = f.get('method', 'cash') === 'cash';
  const [o, p] = combos.createOrder(intArg(f, 'combo'), clock.localToday(), { channel: 'WALK_IN', createdBy: c.user.id, customerName: f.get('name', '').trim() || 'Khách vãng lai',
    customerPhone: f.get('phone', '').trim() || null, cashStaff: cash ? c.user : null, seatCodes: seatMap.parse(f.get('seat')) });
  if (!cash) return redirect(`/pay/${p.code}`);
  flash(`Đã bán combo ${o.code} (thu tiền mặt).`, 'success');
  return redirect('/staff/combos');
}, () => redirect('/staff/combos'));

// ---------- ca làm việc ----------
function shift(c) {
  if (c.method === 'POST') {
    guard(() => {
      if (c.form.get('do') === 'open') {
        shifts.openShift(c.user, intArg(c.form, 'opening_cash', 0, 0));
        flash('Đã mở ca.', 'success');
      } else {
        const s = shifts.closeShift(c.user, intArg(c.form, 'counted_cash', 0, 0), cut(c.form.get('note', ''), 200));
        audit.log('shift.close', 'shift', s.id, { after: { diff: s.difference } });
        flash(`Đã đóng ca. Chênh lệch tiền mặt: ${clock.vnd(s.difference)}.`, 'success');
      }
    }, () => {});
    return redirect('/staff/shift');
  }
  const cur = shiftOf(c);
  return render('staff/shift.html', { cur, summary: cur ? shifts.summary(cur.id) : null,
    history: db.q('SELECT * FROM shifts WHERE staff_id=? AND closed_at IS NOT NULL ORDER BY id DESC LIMIT 10', [c.user.id]) });
}
const door = () => render('staff/door.html', { devices: db.q('SELECT d.*, r.name AS room_name FROM iot_devices d JOIN rooms r ON r.id=d.room_id ORDER BY r.floor, r.name') });

module.exports = (r) => {
  r.get('/staff', front(dashboard));
  r.post('/staff/checkin', front(checkin));
  r.get('/staff/booking/:code', front(booking));
  r.post('/staff/booking/:code/:action', front(bookingAction));
  r.both('/staff/walkin', front(walkin));
  r.get('/staff/board', front(board));
  r.get('/staff/fnb', kitchen(fnbQueue));
  r.post('/staff/fnb/:id(\\d+)/:action', requireRoles('FNB_STAFF', 'ADMIN')(fnbAction));
  r.both('/staff/pos', kitchen(pos));
  r.get('/staff/combos', front(combosToday));
  r.post('/staff/combos/sell', front(comboSell));
  r.post('/staff/combos/:id(\\d+)/:action', front(comboAction));
  r.both('/staff/shift', kitchen(shift));
  r.get('/staff/door', front(door));
};

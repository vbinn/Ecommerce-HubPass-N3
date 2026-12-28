'use strict';
/** Số liệu Dashboard và báo cáo. Ngày địa phương = UTC + 7 giờ. */
const clock = require('../clock');
const db = require('../db');
const access = require('./access');
const combos = require('./combos');
const loyalty = require('./loyalty');
const settings = require('./settings');
const { round1 } = require('../py');

const REV = 'COALESCE(SUM(paid_amount),0)';
function localDays(n) {
  const today = clock.localNow().startOfDay();
  return Array.from({ length: n }, (_, i) => today.minus((n - 1 - i) * clock.DAY).strftime('%Y-%m-%d'));
}
const label = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** [đã thu, đã hoàn] */
function revenueBetween(a, b) {
  return [
    db.val(`SELECT ${REV} FROM payments WHERE status='PAID' AND date(paid_at,'+7 hours') BETWEEN ? AND ?`, [a, b], 0),
    db.val("SELECT COALESCE(SUM(amount),0) FROM refunds WHERE status='DONE' AND date(done_at,'+7 hours') BETWEEN ? AND ?", [a, b], 0),
  ];
}

exports.kpis = () => {
  const today = clock.localToday(), d7 = localDays(7)[0], d30 = localDays(30)[0], n = (sql, args = []) => db.val(sql, args, 0);
  const [g1, r1] = revenueBetween(today, today), [g7, r7] = revenueBetween(d7, today), [g30, r30] = revenueBetween(d30, today);
  return {
    revenue_today: g1 - r1, revenue_7d: g7 - r7, revenue_30d: g30 - r30, gross_30d: g30, refunded_30d: r30,
    orders_today: n("SELECT COUNT(*) FROM bookings WHERE date(created_at,'+7 hours')=? AND status NOT IN ('EXPIRED')", [today]),
    orders_30d: n("SELECT COUNT(*) FROM bookings WHERE date(created_at,'+7 hours')>=? AND status IN ('CONFIRMED','IN_USE','COMPLETED')", [d30]),
    customers: n("SELECT COUNT(*) FROM users WHERE role='CUSTOMER'"),
    new_customers_7d: n("SELECT COUNT(*) FROM users WHERE role='CUSTOMER' AND date(created_at,'+7 hours')>=?", [d7]),
    pending_payment: n("SELECT COUNT(*) FROM bookings WHERE status='PENDING_PAYMENT'"),
    to_serve: n("SELECT COUNT(*) FROM fnb_orders WHERE status IN ('NEW','PREPARING')"),
    refunds_due: n("SELECT COUNT(*) FROM refunds WHERE status='DUE'"),
    refunds_due_amount: n("SELECT COALESCE(SUM(amount),0) FROM refunds WHERE status='DUE'"),
    unmatched: n("SELECT COUNT(*) FROM bank_transactions WHERE status IN ('UNMATCHED','LATE')"),
    surcharge_unpaid: n('SELECT COUNT(*) FROM bookings WHERE surcharge_amount>0 AND surcharge_paid=0'),
    in_use: n("SELECT COUNT(*) FROM bookings WHERE status='IN_USE'"),
    hall: access.hallStatus(),
    rooms_active: n("SELECT COUNT(*) FROM rooms WHERE status='ACTIVE'"),
  };
};

/** Các hàm dưới trả về [nhãn, giá trị] để vẽ biểu đồ. */
exports.revenueByDay = (n = 14) => {
  const days = localDays(n);
  const rows = Object.fromEntries(db.q(`SELECT date(paid_at,'+7 hours') d, ${REV} v FROM payments WHERE status='PAID' AND date(paid_at,'+7 hours')>=? GROUP BY d`, [days[0]]).map((r) => [r.d, r.v]));
  return [days.map(label), days.map((d) => rows[d] ?? 0)];
};
const hourOf = (key) => Number(settings.get(key).slice(0, 2));
exports.peakHours = (n = 30) => {
  const rows = Object.fromEntries(db.q("SELECT CAST(strftime('%H', datetime(start_at,'+7 hours')) AS INTEGER) h, COUNT(*) c FROM bookings "
    + "WHERE status IN ('CONFIRMED','IN_USE','COMPLETED') AND date(start_at,'+7 hours')>=? GROUP BY h", [localDays(n)[0]]).map((r) => [r.h, r.c]));
  const hrs = [];
  for (let h = hourOf('open_time'); h < hourOf('close_time'); h++) hrs.push(h);
  return [hrs.map((h) => `${String(h).padStart(2, '0')}h`), hrs.map((h) => rows[h] ?? 0)];
};
/** Tỷ lệ lấp đầy phòng riêng = giờ đã đặt / (số phòng × giờ mở cửa). */
exports.occupancyByDay = (n = 14) => {
  const days = localDays(n);
  const rooms = db.val("SELECT COUNT(*) FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE t.booking_mode='EXCLUSIVE' AND r.status!='HIDDEN'", [], 1);
  const rows = Object.fromEntries(db.q("SELECT date(b.start_at,'+7 hours') d, SUM((julianday(b.end_at)-julianday(b.start_at))*24) h FROM bookings b "
    + 'JOIN rooms r ON r.id=b.room_id JOIN room_types t ON t.id=r.type_id '
    + "WHERE t.booking_mode='EXCLUSIVE' AND b.status IN ('CONFIRMED','IN_USE','COMPLETED') AND date(b.start_at,'+7 hours')>=? GROUP BY d", [days[0]]).map((r) => [r.d, r.h]));
  const cap = Math.max(1, rooms * (hourOf('close_time') - hourOf('open_time')));
  return [days.map(label), days.map((d) => round1((100 * (rows[d] ?? 0)) / cap))];
};

const PURPOSES = { BOOKING: 'Đặt phòng', EXTEND: 'Gia hạn', COMBO: 'Combo', FNB: 'Đồ ăn & nước', SURCHARGE: 'Phụ phí quá giờ' };
exports.revenueByPurpose = (n = 30) => db.q(
  `SELECT purpose, ${REV} v, COUNT(*) n FROM payments WHERE status='PAID' AND date(paid_at,'+7 hours')>=? GROUP BY purpose ORDER BY v DESC`, [localDays(n)[0]])
  .map((r) => [PURPOSES[r.purpose] ?? r.purpose, r.v, r.n]);
exports.topRoomTypes = (n = 30, limit = 6) => db.q(
  'SELECT t.name, COUNT(*) bookings, COALESCE(SUM(b.total_amount-b.addons_amount),0) revenue FROM bookings b JOIN rooms r ON r.id=b.room_id JOIN room_types t ON t.id=r.type_id '
  + "WHERE b.status IN ('CONFIRMED','IN_USE','COMPLETED') AND date(b.start_at,'+7 hours')>=? GROUP BY t.id ORDER BY bookings DESC LIMIT ?", [localDays(n)[0], limit]);
exports.topFnb = (n = 30, limit = 6) => db.q(
  'SELECT i.name, SUM(i.qty) qty, SUM(i.qty*i.price) revenue FROM fnb_order_items i JOIN fnb_orders o ON o.id=i.order_id '
  + "WHERE o.status IN ('NEW','PREPARING','SERVED') AND date(o.created_at,'+7 hours')>=? GROUP BY i.item_id ORDER BY qty DESC LIMIT ?", [localDays(n)[0], limit]);
exports.topCombos = (n = 30, limit = 5) => db.q(
  'SELECT c.name, COUNT(*) n, SUM(o.total_amount) revenue FROM combo_orders o JOIN combos c ON c.id=o.combo_id '
  + "WHERE o.status IN ('CONFIRMED','IN_USE','COMPLETED') AND o.use_date>=? GROUP BY c.id ORDER BY n DESC LIMIT ?", [localDays(n)[0], limit]);

// ---------- tổng hợp trực quan trên Dashboard (chỉ đọc, không ghi CSDL) ----------
const VALID = "('CONFIRMED','IN_USE','COMPLETED')";
const pctOf = (v, total) => (total > 0 ? Math.round((100 * v) / total) : 0);
/** Tình trạng từng phòng lúc này, theo thứ tự ưu tiên: bảo trì, đang có người, còn khách đến hôm nay, trống. Bỏ phòng ẩn. */
exports.roomSummary = () => {
  const now = clock.toDb(clock.now()), hall = access.hallStatus();
  const rows = db.q("SELECT r.id, r.status, t.id type_id, t.name type_name, "
    + "EXISTS(SELECT 1 FROM bookings b WHERE b.room_id=r.id AND b.status='IN_USE') busy, "
    + "EXISTS(SELECT 1 FROM bookings b WHERE b.room_id=r.id AND b.status='CONFIRMED' AND b.end_at>? AND date(b.start_at,'+7 hours')=?) soon "
    + "FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.status!='HIDDEN' ORDER BY t.capacity DESC, t.id", [now, clock.localToday()]);
  const zero = () => ({ busy: 0, soon: 0, free: 0, maintenance: 0, total: 0 }), all = zero(), types = new Map();
  for (const r of rows) {
    const s = r.status === 'MAINTENANCE' ? 'maintenance' : r.busy || (r.id === hall.room?.id && hall.combos_in_use) ? 'busy' : r.soon ? 'soon' : 'free';
    if (!types.has(r.type_id)) types.set(r.type_id, { name: r.type_name, ...zero() });
    for (const x of [all, types.get(r.type_id)]) { x[s]++; x.total++; }
  }
  return { ...all, types: [...types.values()] };
};
/** Đơn phòng có ngày sử dụng trong n ngày qua (gồm hôm nay); trùng bộ lọc từ–đến của /admin/bookings. */
exports.bookingSummary = (n = 30, chartDays = 14) => {
  const days = localDays(n), from = days[0], to = days.at(-1), D = "date(start_at,'+7 hours')", next7 = clock.localNow().plus(7 * clock.DAY).strftime('%Y-%m-%d');
  const st = db.q(`SELECT status, COUNT(*) n FROM bookings WHERE ${D} BETWEEN ? AND ? GROUP BY status ORDER BY n DESC, status`, [from, to]);
  const total = st.reduce((s, r) => s + r.n, 0), count = (...k) => st.filter((r) => k.includes(r.status)).reduce((s, r) => s + r.n, 0);
  const cd = days.slice(-chartDays), byDay = {};
  for (const r of db.q(`SELECT ${D} d, channel, COUNT(*) n FROM bookings WHERE status IN ${VALID} AND ${D} BETWEEN ? AND ? GROUP BY d, channel`, [cd[0], to])) byDay[`${r.d}|${r.channel}`] = r.n;
  const cancelled = count('CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_FACILITY'), noShow = count('NO_SHOW');
  return {
    from, to, total, statuses: st.map((r) => ({ ...r, pct: pctOf(r.n, total) })), cancelled, cancelled_pct: pctOf(cancelled, total), no_show: noShow, no_show_pct: pctOf(noShow, total),
    today: db.val(`SELECT COUNT(*) FROM bookings WHERE status IN ${VALID} AND ${D}=?`, [to], 0),
    next7: db.val(`SELECT COUNT(*) FROM bookings WHERE status='CONFIRMED' AND ${D}>? AND ${D}<=?`, [to, next7], 0),
    labels: cd.map(label), online: cd.map((d) => byDay[`${d}|ONLINE`] ?? 0), walk_in: cd.map((d) => byDay[`${d}|WALK_IN`] ?? 0),
  };
};
/** Khách theo hạng (cùng ngưỡng với loyalty.tierFor), khách có đơn trong n ngày và khách chi nhiều nhất. */
exports.customerSummary = (n = 30, limit = 5) => {
  const total = db.val("SELECT COUNT(*) FROM users WHERE role='CUSTOMER'", [], 0), tiers = loyalty.tiers();
  const list = tiers.map((t, i) => {
    const c = db.val("SELECT COUNT(*) FROM users WHERE role='CUSTOMER' AND total_spent>=? AND total_spent<?", [t.min_spent, tiers[i + 1]?.min_spent ?? Number.MAX_SAFE_INTEGER], 0);
    return { name: t.name, min_spent: t.min_spent, n: c, pct: pctOf(c, total) };
  });
  const o = db.q1('SELECT COUNT(*) buyers, COALESCE(SUM(n>=2),0) returning_n FROM (SELECT x.user_id, COUNT(*) n, MAX(x.d) last FROM ('
    + `SELECT user_id, date(created_at,'+7 hours') d FROM bookings WHERE status IN ${VALID} UNION ALL SELECT user_id, date(created_at,'+7 hours') FROM combo_orders WHERE status IN ${VALID}`
    + ") x JOIN users u ON u.id=x.user_id AND u.role='CUSTOMER' GROUP BY x.user_id HAVING last>=?)", [localDays(n)[0]]);
  return { total, tiers: list, buyers: o.buyers, returning: o.returning_n, returning_pct: pctOf(o.returning_n, o.buyers),
    top: db.q("SELECT id, full_name, total_spent FROM users WHERE role='CUSTOMER' AND total_spent>0 ORDER BY total_spent DESC, id LIMIT ?", [limit]).map((u) => ({ ...u, tier: loyalty.tierFor(u)?.name ?? '—' })) };
};
/** Combo hôm nay, số suất đã giữ 7 ngày tới (cùng cách tính với trang bán combo) và doanh số theo loại. */
exports.comboSummary = (n = 30) => {
  const now = clock.localNow(), today = clock.localToday(), st = Object.fromEntries(db.q('SELECT status, COUNT(*) n FROM combo_orders WHERE use_date=? GROUP BY status', [today]).map((r) => [r.status, r.n]));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = now.plus(i * clock.DAY).strftime('%Y-%m-%d'), s = combos.dayStatus(d);
    return { label: i ? label(d) : 'Hôm nay', ...s, pct: Math.min(100, pctOf(s.sold, s.capacity)) };
  });
  const top = exports.topCombos(n), max = Math.max(0, ...top.map((r) => r.n));
  return { today: days[0], days, waiting: st.CONFIRMED ?? 0, in_use: st.IN_USE ?? 0, completed: st.COMPLETED ?? 0,
    drinks_left: db.val("SELECT COALESCE(SUM(MAX(0,drink_qty-drinks_claimed)),0) FROM combo_orders WHERE status='IN_USE'", [], 0), top: top.map((r) => ({ ...r, pct: pctOf(r.n, max) })) };
};

/** CSV có BOM để Excel đọc đúng tiếng Việt. */
exports.toCsv = (header, rows) => {
  const cell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  return '\ufeff' + [header, ...rows].map((r) => r.map(cell).join(',') + '\r\n').join('');
};

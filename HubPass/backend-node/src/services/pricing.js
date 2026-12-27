'use strict';
/** Tính giá: đơn giá theo loại phòng × hệ số khung giờ (30 phút/slot) → khuyến mãi/hạng thành viên → voucher. */
const clock = require('../clock');
const db = require('../db');
const loyalty = require('./loyalty');
const settings = require('./settings');
const vouchers = require('./vouchers');
const { VoucherError, roundK } = require('./common');

function multiplierAt(local, rules) {
  let best = 1;
  const wd = String(local.weekday()), hm = local.strftime('%H:%M');
  for (const r of rules) {
    if (!r.days.split(',').includes(wd) || hm < r.start_time) continue;
    if (hm < r.end_time || r.end_time === '23:59') best = Math.max(best, r.multiplier);
  }
  return best;
}

exports.hourlyRate = (rt, scope, seats) => {
  if (scope === 'WHOLE') return rt.whole_price_per_hour;
  if (scope === 'SEATS') return rt.price_per_hour * Math.max(1, seats);
  return rt.price_per_hour;
};

/** Giá của khoảng [start, end) (UTC) trước giảm giá. */
exports.rangePrice = (rt, start, end, scope = 'ROOM', seats = 0) => {
  const step = settings.getInt('slot_minutes') * clock.MIN;
  const rules = db.q('SELECT * FROM pricing_rules WHERE active=1');
  const rate = exports.hourlyRate(rt, scope, seats);
  let total = 0;
  for (let t = start; t < end; t = t.plus(step)) {
    const seg = Math.min(step, end - t);
    total += rate * (seg / 1000 / 3600) * multiplierAt(clock.toLocal(t), rules);
  }
  return roundK(total, settings.getInt('round_to'));
};

exports.activePromo = (roomTypeId) => {
  const now = clock.nowDb();
  return db.q1('SELECT * FROM promotions WHERE active=1 AND starts_at<=? AND ends_at>=? AND (room_type_id IS NULL OR room_type_id=?) '
    + 'ORDER BY discount_percent DESC LIMIT 1', [now, now, roomTypeId]);
};

/** Chọn mức lớn hơn giữa khuyến mãi đang chạy và ưu đãi hạng (không cộng dồn). */
function bestDiscount(user, roomTypeId) {
  let pct = 0, label = '';
  const p = exports.activePromo(roomTypeId);
  if (p) { pct = p.discount_percent; label = p.name; }
  const t = user ? loyalty.tierFor(user) : null;
  if (t && t.discount_percent > pct) { pct = t.discount_percent; label = `Hạng ${t.name}`; }
  return [pct, label];
}

exports.quote = (room, start, end, scope = 'ROOM', seats = 0, user = null, voucherCode = null) => {
  const rt = db.q1('SELECT * FROM room_types WHERE id=?', [room.type_id]);
  const base = exports.rangePrice(rt, start, end, scope, seats);
  const [pct, label] = bestDiscount(user, rt.id);
  const promo = pct ? roundK((base * pct) / 100, settings.getInt('round_to')) : 0;
  const afterPromo = base - promo;
  let voucher = null, vdisc = 0, verr = null;
  if (voucherCode) {
    try { [voucher, vdisc] = vouchers.validate(voucherCode, user, 'BOOKING', afterPromo); }
    catch (e) { if (!(e instanceof VoucherError)) throw e; verr = e.message; }
  }
  return {
    base_amount: base, discount_percent: pct, discount_label: label || '', promo_discount: promo, voucher, voucher_discount: vdisc,
    voucher_error: verr, room_total: Math.max(0, afterPromo - vdisc), minutes: Math.floor((end - start) / clock.MIN),
  };
};

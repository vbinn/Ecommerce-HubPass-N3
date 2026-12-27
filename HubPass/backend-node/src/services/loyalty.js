'use strict';
/** Thành viên, điểm thưởng, đổi điểm lấy voucher. */
const clock = require('../clock');
const db = require('../db');
const settings = require('./settings');
const { BusinessError, genCode } = require('./common');

exports.tiers = () => db.q('SELECT * FROM membership_tiers ORDER BY min_spent');
exports.tierFor = (user) => exports.tiers().filter((t) => (user?.total_spent ?? 0) >= t.min_spent).at(-1) ?? null;
exports.tierRank = (name) => Math.max(0, exports.tiers().findIndex((t) => t.name.toLowerCase() === name.toLowerCase()));
exports.tierProgress = (user, tier, nextTier) => {
  if (!nextTier) return 100;
  const minCurrent = tier?.min_spent ?? 0;
  return Math.max(4, Math.min(100, Math.round(((user.total_spent - minCurrent) / Math.max(1, nextTier.min_spent - minCurrent)) * 100)));
};
/** [hạng kế tiếp, số tiền còn thiếu] */
exports.nextTier = (user) => {
  const t = exports.tiers().find((x) => x.min_spent > user.total_spent);
  return t ? [t, t.min_spent - user.total_spent] : [null, 0];
};

exports.addPoints = (userId, points, kind, ref, note) => {
  const bal = Math.max(0, db.q1('SELECT points FROM users WHERE id=?', [userId]).points + points);
  db.x('UPDATE users SET points=? WHERE id=?', [bal, userId]);
  db.insert('loyalty_transactions', { user_id: userId, points, kind, ref, note, balance_after: bal, created_at: clock.nowDb() });
  return bal;
};

/** Cộng điểm theo số tiền dịch vụ thực trả, nhân hệ số hạng; cập nhật tổng chi tiêu. */
exports.award = (userId, amount, ref, note = 'Hoàn tất dịch vụ') => {
  if (!userId || amount <= 0) return 0;
  const u = db.q1('SELECT * FROM users WHERE id=?', [userId]);
  if (!u || u.role !== 'CUSTOMER') return 0;
  const mult = exports.tierFor(u)?.points_multiplier ?? 1;
  const pts = Math.trunc((amount / 1000) * settings.getFloat('points_per_1000') * mult);
  db.x('UPDATE users SET total_spent=total_spent+? WHERE id=?', [amount, userId]);
  if (pts > 0) exports.addPoints(userId, pts, 'EARN', ref, note);
  return pts;
};

exports.redeem = (userId) => {
  const need = settings.getInt('redeem_points'), value = settings.getInt('redeem_value');
  const u = db.q1('SELECT * FROM users WHERE id=?', [userId]);
  if (u.points < need) throw new BusinessError(`Cần tối thiểu ${need} điểm để đổi voucher (bạn có ${u.points}).`);
  const now = clock.now(), code = genCode('PT', 6);
  db.insert('vouchers', {
    code, description: `Voucher đổi ${need} điểm`, type: 'FIXED', value, max_discount: 0, min_order: 0, starts_at: clock.toDb(now),
    ends_at: clock.toDb(now.plus(60 * clock.DAY)), usage_limit: 1, per_user_limit: 1, audience: 'ALL', applies_to: 'ALL', owner_user_id: userId,
    is_public: 0, active: 1, created_at: clock.toDb(now),
  });
  exports.addPoints(userId, -need, 'REDEEM', `voucher:${code}`, 'Đổi điểm lấy voucher');
  return [code, value];
};

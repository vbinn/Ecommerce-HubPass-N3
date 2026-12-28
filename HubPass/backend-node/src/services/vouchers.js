'use strict';
/** Voucher: kiểm tra đủ 6 điều kiện (tồn tại, hiệu lực, điều kiện đơn, mức giảm, số lần dùng, đối tượng). */
const clock = require('../clock');
const db = require('../db');
const loyalty = require('./loyalty');
const { VoucherError, roundK } = require('./common');

/** Trả về [voucher, số tiền giảm]. kind: 'BOOKING' | 'COMBO'. basis: tiền dịch vụ trước voucher. */
exports.validate = (code, user, kind, basis) => {
  const fail = (msg) => { throw new VoucherError(msg); };
  code = (code || '').trim();
  if (!code) fail('Vui lòng nhập mã giảm giá.');
  const v = db.q1('SELECT * FROM vouchers WHERE code=?', [code]);
  if (!v || !v.active) fail('Mã giảm giá không tồn tại hoặc đã bị tắt.');                          // 1. tồn tại
  const now = clock.nowDb();
  if (now < v.starts_at) fail('Mã giảm giá chưa đến thời gian áp dụng.');                           // 2. hiệu lực
  if (now > v.ends_at) fail('Mã giảm giá đã hết hạn.');
  if (!['ALL', kind].includes(v.applies_to)) fail('Mã này không áp dụng cho loại đơn hiện tại.');
  if (basis < v.min_order) fail(`Đơn tối thiểu ${clock.vnd(v.min_order)} để dùng mã này.`);         // 3. điều kiện đơn
  if (v.owner_user_id && user?.id !== v.owner_user_id) fail('Mã này thuộc về tài khoản khác.');
  if (v.audience !== 'ALL') {                                                                       // 6. đối tượng
    if (!user) fail('Vui lòng đăng nhập để dùng mã này.');
    if (['SILVER', 'GOLD'].includes(v.audience)) {
      const t = loyalty.tierFor(user);
      if (!t || loyalty.tierRank(t.name) < loyalty.tierRank(v.audience)) fail(`Mã dành cho hạng ${v.audience[0]}${v.audience.slice(1).toLowerCase()} trở lên.`);
    }
    if (v.audience === 'NEW' && db.val("SELECT COUNT(*) FROM bookings WHERE user_id=? AND status='COMPLETED'", [user.id], 0)) fail('Mã chỉ dành cho khách mới.');
  }
  if (v.usage_limit > 0                                                                             // 5. số lần dùng
    && db.val("SELECT COUNT(*) FROM voucher_usages WHERE voucher_id=? AND status IN ('RESERVED','USED')", [v.id], 0) >= v.usage_limit) fail('Mã giảm giá đã hết lượt sử dụng.');
  if (user && v.per_user_limit > 0
    && db.val("SELECT COUNT(*) FROM voucher_usages WHERE voucher_id=? AND user_id=? AND status IN ('RESERVED','USED')", [v.id, user.id], 0) >= v.per_user_limit) {
    fail('Bạn đã dùng hết số lần cho phép của mã này.');
  }
  let d = v.value;                                                                                  // 4. mức giảm
  if (v.type === 'PERCENT') {
    d = roundK((basis * v.value) / 100);
    if (v.max_discount > 0) d = Math.min(d, v.max_discount);
  }
  return [v, Math.max(0, Math.min(d, basis))];
};

exports.reserve = (voucherId, userId, refType, refId, amount) => db.insert('voucher_usages',
  { voucher_id: voucherId, user_id: userId, ref_type: refType, ref_id: refId, amount, status: 'RESERVED', created_at: clock.nowDb() });
exports.commit = (refType, refId) => db.x("UPDATE voucher_usages SET status='USED' WHERE ref_type=? AND ref_id=? AND status='RESERVED'", [refType, refId]);
/** Giữ lại lượt dùng voucher khi khôi phục đơn hết hạn (giá đơn vẫn đã trừ voucher). */
exports.reclaim = (refType, refId) => db.x("UPDATE voucher_usages SET status='RESERVED' WHERE ref_type=? AND ref_id=? AND status='RELEASED'", [refType, refId]);
exports.release = (refType, refId, includeUsed = false) => db.x(
  `UPDATE voucher_usages SET status='RELEASED' WHERE ref_type=? AND ref_id=? AND status IN ${includeUsed ? "('RESERVED','USED')" : "('RESERVED')"}`, [refType, refId]);

/** Các mã khách đang thấy được (mã riêng + mã công khai), kèm lý do nếu chưa dùng được. Mã dùng được đứng trước. */
exports.listFor = (user, kind, basis) => {
  const rows = db.q('SELECT * FROM vouchers WHERE active=1 AND ends_at>=? AND applies_to IN (\'ALL\',?) '
    + 'AND (owner_user_id=? OR (owner_user_id IS NULL AND is_public=1)) ORDER BY ends_at', [clock.nowDb(), kind, user.id]);
  return rows.map((v) => {
    try {
      const [, discount] = exports.validate(v.code, user, kind, basis);
      return { code: v.code, description: v.description, ok: true, discount };
    } catch (e) {
      if (!(e instanceof VoucherError)) throw e;
      return { code: v.code, description: v.description, ok: false, reason: e.message };
    }
  }).sort((a, b) => (b.ok - a.ok) || ((b.discount || 0) - (a.discount || 0)));
};

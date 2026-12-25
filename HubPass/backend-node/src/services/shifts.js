'use strict';
/** Ca làm việc và đối soát tiền mặt cuối ca. */
const clock = require('../clock');
const db = require('../db');
const { BusinessError } = require('./common');

exports.current = (staffId) => db.q1('SELECT * FROM shifts WHERE staff_id=? AND closed_at IS NULL ORDER BY id DESC LIMIT 1', [staffId]);
exports.requireOpen = (staff) => {
  const s = exports.current(staff.id);
  if (!s) throw new BusinessError('Bạn cần mở ca làm việc trước khi thu tiền mặt (Nhân viên → Ca làm việc).');
  return s;
};
exports.openShift = (staff, openingCash) => {
  if (exports.current(staff.id)) throw new BusinessError('Bạn đang có một ca chưa đóng.');
  if (openingCash < 0) throw new BusinessError('Tiền đầu ca không hợp lệ.');
  return db.insert('shifts', { staff_id: staff.id, opened_at: clock.nowDb(), opening_cash: openingCash });
};
exports.cashIn = (id) => db.val("SELECT COALESCE(SUM(paid_amount),0) FROM payments WHERE shift_id=? AND method='CASH' AND status='PAID'", [id], 0);
exports.summary = (id) => {
  const shift = db.q1('SELECT * FROM shifts WHERE id=?', [id]), cash = exports.cashIn(id);
  return { shift, cash, expected: shift.opening_cash + cash,
    by_purpose: db.q("SELECT purpose, COUNT(*) n, SUM(paid_amount) total FROM payments WHERE shift_id=? AND status='PAID' GROUP BY purpose", [id]) };
};
exports.closeShift = (staff, counted, note = '') => {
  const s = exports.current(staff.id);
  if (!s) throw new BusinessError('Không có ca đang mở.');
  if (counted < 0) throw new BusinessError('Số tiền kiểm đếm không hợp lệ.');
  const expected = s.opening_cash + exports.cashIn(s.id);
  db.x('UPDATE shifts SET closed_at=?, expected_cash=?, counted_cash=?, difference=?, note=? WHERE id=?',
    [clock.nowDb(), expected, counted, counted - expected, note, s.id]);
  return db.q1('SELECT * FROM shifts WHERE id=?', [s.id]);
};

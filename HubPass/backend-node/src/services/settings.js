'use strict';
/** Tham số cấu hình hệ thống (Admin chỉnh được trong /admin/settings). Không hard-code trong nghiệp vụ. */
const db = require('../db');
const { cur } = require('../context');

// key: [giá trị mặc định, nhãn tiếng Việt, nhóm]
const DEFAULTS = {
  business_name: ['HubPass Study Hub', 'Tên cơ sở', 'Cơ sở'],
  address: ['Số 59C Nguyễn Đình Chiểu, Quận 3, TP.HCM', 'Địa chỉ', 'Cơ sở'],
  lat: ['10.7826', 'Vĩ độ', 'Cơ sở'],
  lng: ['106.6955', 'Kinh độ', 'Cơ sở'],
  phone: ['0900 000 000', 'Điện thoại liên hệ', 'Cơ sở'],
  contact_email: ['hotro@hubpass.local', 'Email liên hệ', 'Cơ sở'],
  open_time: ['07:00', 'Giờ mở cửa (HH:MM)', 'Giờ & đặt chỗ'],
  close_time: ['22:00', 'Giờ đóng cửa (HH:MM)', 'Giờ & đặt chỗ'],
  slot_minutes: ['60', 'Bước thời gian (phút)', 'Giờ & đặt chỗ'],   // trước đây là '30'
  min_hours: ['1', 'Thời lượng tối thiểu (giờ)', 'Giờ & đặt chỗ'],
  max_hours: ['8', 'Thời lượng tối đa (giờ)', 'Giờ & đặt chỗ'],
  advance_days: ['30', 'Đặt trước tối đa (ngày)', 'Giờ & đặt chỗ'],
  min_notice_minutes: ['30', 'Đặt sát giờ nhất (phút trước giờ bắt đầu)', 'Giờ & đặt chỗ'],
  buffer_minutes: ['10', 'Đệm dọn phòng giữa hai booking (phút)', 'Giờ & đặt chỗ'],
  hold_minutes: ['10', 'Thời gian giữ chỗ chờ thanh toán (phút)', 'Giờ & đặt chỗ'],
  max_pending_per_user: ['2', 'Số đơn chờ thanh toán tối đa mỗi khách', 'Giờ & đặt chỗ'],
  whole_hall_min_notice_hours: ['24', 'Thuê nguyên phòng lớn: đặt trước tối thiểu (giờ)', 'Giờ & đặt chỗ'],
  hall_booking_quota: ['100', 'Phòng 100 chỗ: hạn mức ghế đặt theo giờ', 'Phòng 100 chỗ'],
  hall_combo_quota: ['40', 'Phòng 100 chỗ: hạn mức combo/vãng lai mỗi ngày', 'Phòng 100 chỗ'],
  cancel_full_hours: ['24', 'Hủy trước ≥ X giờ: hoàn 100%', 'Hủy & hoàn tiền'],
  cancel_half_hours: ['2', 'Hủy trước ≥ X giờ (và < mốc trên): hoàn một phần', 'Hủy & hoàn tiền'],
  cancel_half_percent: ['50', 'Tỷ lệ hoàn ở mốc giữa (%)', 'Hủy & hoàn tiền'],
  reschedule_min_hours: ['12', 'Đổi lịch: yêu cầu trước giờ bắt đầu tối thiểu (giờ)', 'Hủy & hoàn tiền'],
  reschedule_free_count: ['1', 'Số lần đổi lịch miễn phí', 'Hủy & hoàn tiền'],
  compensation_voucher_value: ['30000', 'Voucher đền bù khi cơ sở hủy (đ)', 'Hủy & hoàn tiền'],
  checkin_early_minutes: ['15', 'Cho check-in sớm (phút)', 'Check-in'],
  noshow_grace_minutes: ['15', 'Ân hạn sau giờ bắt đầu (phút) trước khi đánh dấu vắng mặt', 'Check-in'],
  code_after_end_minutes: ['15', 'Mã còn hiệu lực sau giờ kết thúc (phút)', 'Check-in'],
  overtime_grace_minutes: ['10', 'Quá giờ: miễn phí (phút)', 'Check-in'],
  overtime_block_minutes: ['15', 'Quá giờ: tính theo block (phút)', 'Check-in'],
  overtime_multiplier: ['1.5', 'Quá giờ: hệ số đơn giá', 'Check-in'],
  noshow_warn_threshold: ['3', 'Cảnh báo khi vắng mặt ≥ X lần / 30 ngày', 'Check-in'],
  delivery_fee: ['5000', 'Phí phục vụ giao đồ tới phòng/chỗ ngồi (đ)', 'F&B'],
  points_per_1000: ['1', 'Điểm thưởng mỗi 1.000đ', 'Thành viên'],
  redeem_points: ['200', 'Đổi điểm: số điểm cần', 'Thành viên'],
  redeem_value: ['20000', 'Đổi điểm: giá trị voucher (đ)', 'Thành viên'],
  round_to: ['1000', 'Làm tròn tiền đến (đ)', 'Giờ & đặt chỗ'],
};
exports.DEFAULTS = DEFAULTS;

const load = () => Object.fromEntries(db.q('SELECT key, value FROM settings').map((r) => [r.key, r.value]));
/** Trong một yêu cầu web chỉ đọc bảng settings một lần. */
function cache() {
  const c = cur();
  if (!c) return load();
  return (c.settings ??= load());
}
exports.get = (key, def = null) => cache()[key] ?? DEFAULTS[key]?.[0] ?? def;
exports.getFloat = (key) => {
  const v = String(exports.get(key)).trim();
  return v !== '' && Number.isFinite(Number(v)) ? Number(v) : Number(DEFAULTS[key][0]);
};
exports.getInt = (key) => Math.trunc(exports.getFloat(key));
exports.setValue = (key, value) => {
  if (!DEFAULTS[key]) throw new Error(`Không có tham số ${key}`);
  db.x('INSERT INTO settings(key,value,label,grp) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    [key, String(value), DEFAULTS[key][1], DEFAULTS[key][2]]);
  if (cur()) cur().settings = null;
};
exports.seedDefaults = () => {
  for (const [k, [v, label, grp]] of Object.entries(DEFAULTS)) db.x('INSERT OR IGNORE INTO settings(key,value,label,grp) VALUES(?,?,?,?)', [k, v, label, grp]);
};
exports.allGrouped = () => {
  const rows = load(), out = {};
  for (const [key, [dv, label, grp]] of Object.entries(DEFAULTS)) (out[grp] ??= []).push({ key, label, value: rows[key] ?? dv });
  return out;
};

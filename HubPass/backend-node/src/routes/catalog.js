'use strict';
/** Mô tả 9 danh mục quản trị (bảng, cột hiển thị, ô nhập, luật kiểm tra). Thêm/sửa danh mục ở đây, không cần viết trang mới. */
const STATUS_OPTS = [['ACTIVE', 'Đang hoạt động'], ['MAINTENANCE', 'Bảo trì'], ['HIDDEN', 'Ẩn']];

module.exports = {
  rooms: {
    title: 'Phòng', table: 'rooms', order: 'floor, capacity DESC, name', archive: ['status', 'HIDDEN'], stamped: true,
    cols: ['name', 'type_id', 'floor', 'capacity', 'status'],
    fields: [
      { name: 'name', label: 'Tên phòng', type: 'text', req: true },
      { name: 'type_id', label: 'Loại phòng', type: 'select', opts: 'types', req: true },
      { name: 'floor', label: 'Tầng', type: 'number', req: true },
      { name: 'capacity', label: 'Sức chứa (người)', type: 'number', req: true },
      { name: 'status', label: 'Trạng thái', type: 'select', opts: STATUS_OPTS },
      { name: 'description', label: 'Mô tả', type: 'textarea' },
      { name: 'amenities', label: 'Tiện ích (cách nhau dấu phẩy)', type: 'text', help: 'Ví dụ: wifi,máy chiếu,bảng trắng' },
      { name: 'route_hint', label: 'Hướng dẫn đến phòng', type: 'textarea' },
      { name: 'map_x', label: 'Sơ đồ: x', type: 'number' },
      { name: 'map_y', label: 'Sơ đồ: y', type: 'number' },
      { name: 'map_w', label: 'Sơ đồ: rộng', type: 'number' },
      { name: 'map_h', label: 'Sơ đồ: cao', type: 'number' },
    ],
  },
  room_types: {
    title: 'Loại phòng & đơn giá', table: 'room_types', order: 'capacity DESC', archive: null,
    cols: ['name', 'capacity', 'booking_mode', 'price_per_hour', 'whole_price_per_hour'],
    fields: [
      { name: 'name', label: 'Tên loại phòng', type: 'text', req: true },
      { name: 'capacity', label: 'Sức chứa', type: 'number', req: true },
      { name: 'booking_mode', label: 'Cách đặt', type: 'select', opts: [['EXCLUSIVE', 'Nguyên phòng'], ['SEAT', 'Theo ghế']], req: true },
      { name: 'price_per_hour', label: 'Đơn giá/giờ (đ) – phòng SEAT là giá mỗi ghế', type: 'money', req: true },
      { name: 'whole_price_per_hour', label: 'Giá thuê nguyên phòng/giờ (chỉ loại theo ghế)', type: 'money' },
      { name: 'description', label: 'Mô tả', type: 'textarea' },
      { name: 'amenities', label: 'Tiện ích', type: 'text' },
      { name: 'theme', label: 'Màu thẻ', type: 'select', opts: [['blue', 'Xanh'], ['ink', 'Đen']] },
    ],
  },
  pricing_rules: {
    title: 'Hệ số giá theo khung giờ', table: 'pricing_rules', order: 'id', archive: 'delete',
    cols: ['name', 'days', 'start_time', 'end_time', 'multiplier', 'active'],
    fields: [
      { name: 'name', label: 'Tên quy tắc', type: 'text', req: true },
      { name: 'days', label: 'Các thứ áp dụng (0=Thứ hai … 6=Chủ nhật, cách nhau dấu phẩy)', type: 'text', req: true, pattern: /^[0-6](,[0-6])*$/ },
      { name: 'start_time', label: 'Từ giờ (HH:MM)', type: 'time', req: true },
      { name: 'end_time', label: 'Đến giờ (HH:MM)', type: 'time', req: true },
      { name: 'multiplier', label: 'Hệ số (ví dụ 1.2 = +20%)', type: 'float', req: true },
      { name: 'active', label: 'Đang bật', type: 'bool' },
    ],
  },
  closed_dates: {
    title: 'Ngày đóng cửa', table: 'closed_dates', order: 'day DESC', archive: 'delete',
    cols: ['day', 'reason'],
    fields: [
      { name: 'day', label: 'Ngày (YYYY-MM-DD)', type: 'date', req: true },
      { name: 'reason', label: 'Lý do', type: 'text' },
    ],
  },
  promotions: {
    title: 'Khuyến mãi / Flash sale', table: 'promotions', order: 'id DESC', archive: ['active', 0],
    cols: ['name', 'discount_percent', 'room_type_id', 'starts_at', 'ends_at', 'active'],
    fields: [
      { name: 'name', label: 'Tên chương trình', type: 'text', req: true },
      { name: 'banner', label: 'Nội dung quảng cáo', type: 'text' },
      { name: 'discount_percent', label: 'Giảm (%)', type: 'number', req: true, lo: 1, hi: 90 },
      { name: 'room_type_id', label: 'Áp dụng cho loại phòng', type: 'select', opts: 'types_null' },
      { name: 'starts_at', label: 'Bắt đầu', type: 'datetime', req: true },
      { name: 'ends_at', label: 'Kết thúc', type: 'datetime', req: true },
      { name: 'active', label: 'Đang bật', type: 'bool' },
    ],
  },
  vouchers: {
    title: 'Voucher', table: 'vouchers', order: 'id DESC', archive: ['active', 0], stamped: true,
    cols: ['code', 'type', 'value', 'min_order', 'ends_at', 'usage_limit', 'audience', 'active'],
    fields: [
      { name: 'code', label: 'Mã voucher', type: 'text', req: true, pattern: /^[A-Za-z0-9_-]{3,20}$/ },
      { name: 'description', label: 'Mô tả', type: 'text' },
      { name: 'type', label: 'Loại giảm', type: 'select', opts: [['PERCENT', 'Phần trăm'], ['FIXED', 'Số tiền cố định']], req: true },
      { name: 'value', label: 'Giá trị (% hoặc đ)', type: 'number', req: true, lo: 1 },
      { name: 'max_discount', label: 'Giảm tối đa (đ, 0 = không giới hạn)', type: 'money' },
      { name: 'min_order', label: 'Đơn tối thiểu (đ)', type: 'money' },
      { name: 'starts_at', label: 'Bắt đầu', type: 'datetime', req: true },
      { name: 'ends_at', label: 'Hết hạn', type: 'datetime', req: true },
      { name: 'usage_limit', label: 'Tổng số lượt dùng (0 = không giới hạn)', type: 'number' },
      { name: 'per_user_limit', label: 'Số lượt mỗi khách (0 = không giới hạn)', type: 'number' },
      { name: 'audience', label: 'Đối tượng', type: 'select', opts: [['ALL', 'Tất cả'], ['MEMBER', 'Thành viên đã đăng nhập'], ['SILVER', 'Silver trở lên'], ['GOLD', 'Gold'], ['NEW', 'Khách mới']] },
      { name: 'applies_to', label: 'Áp dụng cho', type: 'select', opts: [['ALL', 'Phòng và combo'], ['BOOKING', 'Chỉ đặt phòng'], ['COMBO', 'Chỉ combo']] },
      { name: 'is_public', label: 'Hiển thị công khai trên trang chủ', type: 'bool' },
      { name: 'active', label: 'Đang bật', type: 'bool' },
    ],
  },
  combos: {
    title: 'Combo', table: 'combos', order: 'price', archive: ['active', 0],
    cols: ['name', 'price', 'drink_name', 'active'],
    fields: [
      { name: 'name', label: 'Tên combo', type: 'text', req: true },
      { name: 'description', label: 'Mô tả', type: 'textarea' },
      { name: 'price', label: 'Giá (đ)', type: 'money', req: true },
      { name: 'drink_name', label: 'Đồ uống kèm', type: 'text' },
      { name: 'active', label: 'Đang bán', type: 'bool' },
    ],
  },
  fnb_items: {
    title: 'Thực đơn đồ ăn & nước', table: 'fnb_items', order: 'category, name', archive: ['status', 'HIDDEN'],
    cols: ['name', 'category', 'price', 'stock', 'status'],
    fields: [
      { name: 'name', label: 'Tên món', type: 'text', req: true },
      { name: 'category', label: 'Nhóm', type: 'select', opts: [['DRINK', 'Đồ uống'], ['FOOD', 'Đồ ăn'], ['SNACK', 'Ăn vặt']], req: true },
      { name: 'price', label: 'Giá (đ)', type: 'money', req: true },
      { name: 'stock', label: 'Tồn kho (để trống = không quản lý)', type: 'number', nullable: true },
      { name: 'status', label: 'Trạng thái', type: 'select', opts: [['AVAILABLE', 'Còn hàng'], ['SOLD_OUT', 'Hết hàng'], ['HIDDEN', 'Ẩn']] },
      { name: 'description', label: 'Mô tả', type: 'text' },
    ],
  },
  membership_tiers: {
    title: 'Hạng thành viên', table: 'membership_tiers', order: 'min_spent', archive: null,
    cols: ['name', 'min_spent', 'discount_percent'],
    fields: [
      { name: 'name', label: 'Tên hạng', type: 'text', req: true },
      { name: 'min_spent', label: 'Điểm tối thiểu để lên hạng', type: 'number', req: true, lo: 0 },
      { name: 'discount_percent', label: 'Ưu đãi giảm giá (%)', type: 'number', lo: 0, hi: 50 },
      { name: 'sort', label: 'Thứ tự', type: 'number' },
    ],
  },
};

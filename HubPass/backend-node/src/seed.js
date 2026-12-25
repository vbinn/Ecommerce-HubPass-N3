'use strict';
/** Dữ liệu mẫu để chạy thử ngay. Chỉ chạy khi CSDL chưa có người dùng nào. */
const clock = require('./clock');
const db = require('./db');
const { hashPassword } = require('./security');
const settings = require('./services/settings');
const { genCode } = require('./services/common');

const DEMO_PASSWORD = 'HubPass@123';

function addUser(email, name, role, phone, spent = 0, points = 0) {
  return db.insert('users', { email, password_hash: hashPassword(DEMO_PASSWORD), full_name: name, phone, role, email_verified: 1, total_spent: spent, points,
    member_code: role === 'CUSTOMER' ? genCode('HP', 6) : null, created_at: clock.nowDb() });
}

function run() {
  if (db.val('SELECT COUNT(*) FROM users', [], 0)) return false;
  db.tx(fill);
  return true;
}

function fill() {
  const now = clock.now(), nowS = clock.nowDb(), rows = (table, cols, data) => data.map((d) => db.insert(table, Object.fromEntries(cols.map((c, i) => [c, d[i]]))));
  settings.seedDefaults();
  rows('membership_tiers', ['name', 'min_spent', 'discount_percent', 'points_multiplier', 'sort'], [['Member', 0, 0, 1, 0], ['Silver', 2_000_000, 3, 1.2, 1], ['Gold', 6_000_000, 5, 1.5, 2]]);
  addUser('admin@hubpass.local', 'Quản trị HubPass', 'ADMIN', '0900000001');
  addUser('letan@hubpass.local', 'Lễ tân Minh Anh', 'RECEPTION', '0900000002');
  addUser('fnb@hubpass.local', 'Nhân viên pha chế Hải', 'FNB_STAFF', '0900000003');
  const customers = [
    addUser('khach@hubpass.local', 'Nguyễn Văn An', 'CUSTOMER', '0912345678', 2_300_000, 420),
    addUser('khach2@hubpass.local', 'Trần Thị Bích', 'CUSTOMER', '0987654321'),
    addUser('vip@hubpass.local', 'Lê Quốc Cường', 'CUSTOMER', '0977000111', 6_400_000, 1500),
  ];
  // loại phòng
  const types = [
    ['Khu học chung 100 chỗ', 100, 'SEAT', 15000, 900000, 'Không gian học tập yên tĩnh, đặt từng ghế theo giờ hoặc thuê nguyên phòng cho sự kiện.', 'wifi,ổ cắm,điều hòa,máy in,khu nước uống', 'blue'],
    ['Phòng họp lớn 30 người', 30, 'EXCLUSIVE', 250000, 0, 'Phòng họp có máy chiếu, bảng trắng và hệ thống âm thanh.', 'wifi,máy chiếu,bảng trắng,âm thanh,điều hòa', 'ink'],
    ['Phòng họp trung 20 người', 20, 'EXCLUSIVE', 180000, 0, 'Phòng họp vừa, phù hợp workshop và họp nhóm lớn.', 'wifi,màn hình lớn,bảng trắng,điều hòa', 'blue'],
    ['Phòng nhóm 10 người', 10, 'EXCLUSIVE', 120000, 0, 'Phòng thảo luận nhóm 10 người.', 'wifi,màn hình,bảng trắng,điều hòa', 'ink'],
    ['Phòng nhóm 6 người', 6, 'EXCLUSIVE', 80000, 0, 'Phòng học nhóm nhỏ.', 'wifi,bảng trắng,ổ cắm,điều hòa', 'blue'],
    ['Phòng đôi 2 người', 2, 'EXCLUSIVE', 45000, 0, 'Phòng cho hai người học cùng nhau hoặc phỏng vấn.', 'wifi,ổ cắm,điều hòa', 'ink'],
    ['Phòng đơn 1 người', 1, 'EXCLUSIVE', 30000, 0, 'Phòng riêng yên tĩnh cho một người.', 'wifi,ổ cắm,điều hòa,đèn bàn', 'blue'],
  ];
  const ids = rows('room_types', ['name', 'capacity', 'booking_mode', 'price_per_hour', 'whole_price_per_hour', 'description', 'amenities', 'theme', 'sort'], types.map((t, i) => [...t, i]));
  const byCap = Object.fromEntries(types.map((t, i) => [t[1], { id: ids[i], price: t[3], description: t[5], amenities: t[6] }]));
  // phòng + toạ độ sơ đồ (tầng 1: khu chung + 2 phòng họp; tầng 2: các phòng nhỏ)
  const rooms = [];
  const addRoom = (cap, name, floor, x, y, w, h) => {
    const rt = byCap[cap];
    const hint = cap === 100 ? 'Vào cửa chính, khu học chung nằm ngay phía trước quầy lễ tân.'
      : floor === 2 ? `Từ quầy lễ tân tầng 1, đi cầu thang bên trái lên tầng ${floor}, ${name} nằm trên sơ đồ tầng.` : 'Từ quầy lễ tân tầng 1, đi thẳng dọc hành lang bên phải.';
    const id = db.insert('rooms', { type_id: rt.id, name, floor, capacity: cap, description: rt.description, amenities: rt.amenities, route_hint: hint, map_x: x, map_y: y, map_w: w, map_h: h, created_at: nowS });
    db.insert('iot_devices', { room_id: id, name: `Khóa cửa ${name}`, device_key: genCode('DEV', 12) });
    if (cap !== 100) rooms.push({ id, capacity: cap, price: rt.price });
  };
  addRoom(100, 'Khu học chung', 1, 20, 20, 360, 200);
  addRoom(30, 'Phòng họp A (30)', 1, 400, 20, 180, 100);
  addRoom(20, 'Phòng họp B (20)', 1, 400, 130, 180, 90);
  addRoom(10, 'Phòng nhóm 10-A', 2, 20, 20, 130, 90);
  addRoom(10, 'Phòng nhóm 10-B', 2, 160, 20, 130, 90);
  [300, 400, 500].forEach((x, i) => addRoom(6, `Phòng nhóm 6-${i + 1}`, 2, x, 20, i < 2 ? 85 : 80, 90));
  for (let i = 0; i < 4; i++) addRoom(2, `Phòng đôi ${i + 1}`, 2, 20 + i * 100, 130, 90, 70);
  for (let i = 0; i < 8; i++) addRoom(1, `Phòng đơn ${i + 1}`, 2, 20 + i * 70, 220, 62, 60);
  // giá theo khung giờ, khuyến mãi, voucher, combo, thực đơn
  rows('pricing_rules', ['name', 'days', 'start_time', 'end_time', 'multiplier'], [['Cuối tuần +15%', '5,6', '00:00', '23:59', 1.15], ['Giờ cao điểm 17:00–21:00 +20%', '0,1,2,3,4', '17:00', '21:00', 1.2]]);
  const start = clock.toDb(now.minus(clock.DAY)), far = clock.toDb(now.plus(365 * clock.DAY));
  db.insert('promotions', { name: 'Flash sale phòng đơn −15%', banner: 'Học một mình thật tập trung: phòng đơn giảm 15%', discount_percent: 15, room_type_id: byCap[1].id, starts_at: start, ends_at: clock.toDb(now.plus(30 * clock.DAY)) });
  rows('vouchers', ['code', 'description', 'type', 'value', 'max_discount', 'min_order', 'usage_limit', 'per_user_limit', 'audience', 'applies_to', 'starts_at', 'ends_at', 'created_at'], [
    ['WELCOME10', 'Giảm 10% (tối đa 50.000đ) cho khách mới', 'PERCENT', 10, 50000, 60000, 0, 1, 'NEW', 'ALL', start, far, nowS],
    ['HUBPASS20K', 'Giảm 20.000đ cho đơn từ 100.000đ', 'FIXED', 20000, 0, 100000, 500, 3, 'MEMBER', 'ALL', start, far, nowS],
    ['GOLD15', 'Hạng Gold giảm 15% (tối đa 100.000đ)', 'PERCENT', 15, 100000, 100000, 0, 5, 'GOLD', 'BOOKING', start, far, nowS],
    ['COMBO5K', 'Giảm 5.000đ cho combo', 'FIXED', 5000, 0, 0, 0, 5, 'ALL', 'COMBO', start, far, nowS]]);
  // list_price = ghế 15.000đ/giờ (combo cả ngày chỉ tính 8 giờ) + nước 29.000đ/ly + bánh 25.000đ nếu có. Ngồi càng lâu giảm càng nhiều.
  rows('combos', ['name', 'description', 'price', 'drink_name', 'hours', 'drink_qty', 'list_price'], [
    ['Combo Ngày Tập Trung', '1 chỗ ngồi khu học chung cả ngày + 1 đồ uống tự chọn', 69000, 'Cà phê sữa / trà đào', 0, 1, 149000],
    ['Combo Ngày Thoải Mái', '1 chỗ cả ngày + đồ uống + 1 món ăn nhẹ', 99000, 'Đồ uống + bánh ngọt', 0, 1, 174000],
    ['Combo Khởi Động 3 Giờ', '3 giờ ngồi khu học chung + 1 đồ uống tự chọn', 49000, 'Cà phê sữa / trà đào', 3, 1, 74000],
    ['Combo Nửa Ngày 5 Giờ', '5 giờ ngồi khu học chung + 1 đồ uống tự chọn', 59000, 'Cà phê sữa / trà đào', 5, 1, 104000],
    ['Combo Cả Ngày 2 Ly', '1 chỗ ngồi cả ngày + 2 đồ uống, nhận lúc nào cũng được trong ngày', 79000, 'Cà phê sữa / trà đào', 0, 2, 178000]]);
  rows('fnb_items', ['name', 'category', 'price', 'stock', 'status'], [
    ['Cà phê sữa đá', 'DRINK', 29000, null], ['Cà phê đen', 'DRINK', 25000, null], ['Trà đào cam sả', 'DRINK', 35000, null], ['Trà sữa', 'DRINK', 35000, null],
    ['Nước suối', 'DRINK', 12000, 200], ['Nước cam ép', 'DRINK', 39000, 30], ['Bánh mì trứng', 'FOOD', 29000, 40], ['Mì ly', 'FOOD', 22000, 60],
    ['Sandwich gà', 'FOOD', 39000, 25], ['Bánh ngọt', 'SNACK', 25000, 30], ['Snack khoai tây', 'SNACK', 15000, 80]].map((r) => [...r, 'AVAILABLE']));
  history(customers, rooms);
}

/** Lịch sử 21 ngày gần nhất (đơn đã hoàn tất + đánh giá) để Dashboard có số liệu. */
function history(customers, rooms) {
  let s = 42;                                               // bộ số ngẫu nhiên cố định: lần nào cũng ra cùng kiểu dữ liệu
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  const pick = (a) => a[Math.floor(rnd() * a.length)], buf = 10 * clock.MIN;
  const comments = ['Phòng sạch, wifi mạnh, nhân viên thân thiện.', 'Yên tĩnh, rất hợp để ôn thi.', 'Máy chiếu rõ nét, đặt phòng dễ.',
    'Giá hợp lý, sẽ quay lại.', 'Điều hòa hơi lạnh nhưng tổng thể rất ổn.', 'Check-in bằng QR nhanh gọn.'];
  for (let d = 21; d > 0; d--) {
    const day = clock.localNow().startOfDay().minus(d * clock.DAY);
    for (let k = 3 + Math.floor(rnd() * 5); k > 0; k--) {
      const r = pick(rooms), st = clock.localToUtc(day.plus(pick([8, 9, 10, 13, 14, 15, 17, 18, 19]) * clock.HOUR)), dur = pick([1, 2, 2, 3]), en = st.plus(dur * clock.HOUR);
      // Dữ liệu mẫu cũng theo quy tắc chống trùng lịch (kể cả 10 phút dọn phòng)
      if (db.q1('SELECT 1 FROM bookings WHERE room_id=? AND start_at<? AND end_at>?', [r.id, clock.toDb(en.plus(buf)), clock.toDb(st.minus(buf))])) continue;
      const total = r.price * dur, uid = pick(customers), u = db.q1('SELECT * FROM users WHERE id=?', [uid]), before = clock.toDb(st.minus(clock.DAY));
      const bid = db.insert('bookings', { code: genCode('BK', 6), user_id: uid, customer_name: u.full_name, customer_phone: u.phone, room_id: r.id, start_at: clock.toDb(st), end_at: clock.toDb(en),
        scope: 'ROOM', seats: 0, people: Math.min(r.capacity, 2), status: 'COMPLETED', payment_status: 'PAID', channel: 'ONLINE', base_amount: total, total_amount: total, paid_amount: total,
        created_at: before, confirmed_at: before, checkin_at: clock.toDb(st), checkout_at: clock.toDb(en) });
      db.insert('payments', { code: genCode('HP', 8), purpose: 'BOOKING', ref_type: 'booking', ref_id: bid, amount: total, paid_amount: total, method: 'SEPAY', status: 'PAID', created_at: before, paid_at: before });
      if (rnd() < 0.6) db.insert('reviews', { user_id: uid, room_id: r.id, booking_id: bid, rating: pick([4, 4, 5, 5, 5, 3]), comment: pick(comments), created_at: clock.toDb(en.plus(2 * clock.HOUR)) });
    }
  }
}
module.exports = { run, DEMO_PASSWORD };

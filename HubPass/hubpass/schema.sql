PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER','RECEPTION','FNB_STAFF','ADMIN')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','LOCKED')),
  email_verified INTEGER NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 0,
  total_spent INTEGER NOT NULL DEFAULT 0,
  member_code TEXT UNIQUE,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('VERIFY','RESET')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS membership_tiers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  min_spent INTEGER NOT NULL DEFAULT 0,
  discount_percent INTEGER NOT NULL DEFAULT 0,
  points_multiplier REAL NOT NULL DEFAULT 1.0,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS room_types (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL,
  booking_mode TEXT NOT NULL DEFAULT 'EXCLUSIVE' CHECK (booking_mode IN ('EXCLUSIVE','SEAT')),
  price_per_hour INTEGER NOT NULL,
  whole_price_per_hour INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  amenities TEXT,
  theme TEXT DEFAULT 'blue',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY,
  type_id INTEGER NOT NULL REFERENCES room_types(id),
  name TEXT NOT NULL UNIQUE,
  floor INTEGER NOT NULL DEFAULT 1,
  capacity INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','MAINTENANCE','HIDDEN')),
  description TEXT,
  amenities TEXT,
  route_hint TEXT,
  image TEXT,
  map_x INTEGER DEFAULT 0, map_y INTEGER DEFAULT 0, map_w INTEGER DEFAULT 60, map_h INTEGER DEFAULT 60,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_images (
  id INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  path TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  label TEXT,
  grp TEXT DEFAULT 'general'
);

CREATE TABLE IF NOT EXISTS pricing_rules (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  days TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
  start_time TEXT NOT NULL DEFAULT '00:00',
  end_time TEXT NOT NULL DEFAULT '23:59',
  multiplier REAL NOT NULL DEFAULT 1.0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS closed_dates (
  id INTEGER PRIMARY KEY,
  day TEXT NOT NULL UNIQUE,
  reason TEXT
);

CREATE TABLE IF NOT EXISTS promotions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  banner TEXT,
  discount_percent INTEGER NOT NULL,
  room_type_id INTEGER REFERENCES room_types(id),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS vouchers (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT,
  type TEXT NOT NULL CHECK (type IN ('PERCENT','FIXED')),
  value INTEGER NOT NULL,
  max_discount INTEGER DEFAULT 0,
  min_order INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  usage_limit INTEGER NOT NULL DEFAULT 0,
  per_user_limit INTEGER NOT NULL DEFAULT 1,
  audience TEXT NOT NULL DEFAULT 'ALL' CHECK (audience IN ('ALL','MEMBER','SILVER','GOLD','NEW')),
  applies_to TEXT NOT NULL DEFAULT 'ALL' CHECK (applies_to IN ('ALL','BOOKING','COMBO')),
  owner_user_id INTEGER REFERENCES users(id),
  is_public INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS voucher_usages (
  id INTEGER PRIMARY KEY,
  voucher_id INTEGER NOT NULL REFERENCES vouchers(id),
  user_id INTEGER REFERENCES users(id),
  ref_type TEXT NOT NULL,
  ref_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('RESERVED','USED','RELEASED')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_vu_voucher ON voucher_usages(voucher_id, status);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id),
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'ROOM' CHECK (scope IN ('ROOM','SEATS','WHOLE')),
  seats INTEGER NOT NULL DEFAULT 0,
  seat_codes TEXT,                           -- ghế trên sơ đồ khu học chung, ví dụ 'L1-1,L1-2'
  people INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN
    ('PENDING_PAYMENT','CONFIRMED','IN_USE','COMPLETED','EXPIRED','NO_SHOW','CANCELLED_BY_CUSTOMER','CANCELLED_BY_FACILITY')),
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID','UNDERPAID','PAID','REFUND_DUE','REFUNDED')),
  channel TEXT NOT NULL DEFAULT 'ONLINE' CHECK (channel IN ('ONLINE','WALK_IN')),
  created_by INTEGER REFERENCES users(id),
  base_amount INTEGER NOT NULL DEFAULT 0,
  discount_percent INTEGER NOT NULL DEFAULT 0,
  discount_label TEXT,
  promo_discount INTEGER NOT NULL DEFAULT 0,
  voucher_id INTEGER REFERENCES vouchers(id),
  voucher_discount INTEGER NOT NULL DEFAULT 0,
  addons_amount INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL DEFAULT 0,
  paid_amount INTEGER NOT NULL DEFAULT 0,
  refunded_amount INTEGER NOT NULL DEFAULT 0,
  surcharge_amount INTEGER NOT NULL DEFAULT 0,
  surcharge_paid INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  pending_end_at TEXT,
  pending_expires_at TEXT,
  notes TEXT,
  price_json TEXT,
  reschedule_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  confirmed_at TEXT, checkin_at TEXT, checkout_at TEXT, cancelled_at TEXT,
  cancel_reason TEXT,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  reminded_2h INTEGER NOT NULL DEFAULT 0,
  reminded_15m INTEGER NOT NULL DEFAULT 0,
  reminded_end INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_bk_room_time ON bookings(room_id, start_at, end_at);
CREATE INDEX IF NOT EXISTS ix_bk_user ON bookings(user_id, created_at);
CREATE INDEX IF NOT EXISTS ix_bk_status ON bookings(status, expires_at);

CREATE TABLE IF NOT EXISTS combos (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  price INTEGER NOT NULL,
  drink_name TEXT,
  hours INTEGER NOT NULL DEFAULT 0,          -- số giờ ngồi tính từ lúc check-in, 0 = cả ngày
  drink_qty INTEGER NOT NULL DEFAULT 1,      -- số ly nước kèm theo
  list_price INTEGER NOT NULL DEFAULT 0,     -- giá mua lẻ để so sánh, 0 = không hiển thị ưu đãi
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS combo_orders (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id),
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  combo_id INTEGER NOT NULL REFERENCES combos(id),
  use_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN
    ('PENDING_PAYMENT','CONFIRMED','IN_USE','COMPLETED','EXPIRED','NO_SHOW','CANCELLED_BY_CUSTOMER','CANCELLED_BY_FACILITY')),
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID','UNDERPAID','PAID','REFUND_DUE','REFUNDED')),
  channel TEXT NOT NULL DEFAULT 'ONLINE',
  created_by INTEGER REFERENCES users(id),
  base_amount INTEGER NOT NULL,
  voucher_id INTEGER REFERENCES vouchers(id),
  voucher_discount INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL,
  paid_amount INTEGER NOT NULL DEFAULT 0,
  refunded_amount INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  confirmed_at TEXT, checkin_at TEXT, checkout_at TEXT, cancelled_at TEXT,
  cancel_reason TEXT,
  hours INTEGER NOT NULL DEFAULT 0,          -- chốt theo combo lúc mua
  drink_qty INTEGER NOT NULL DEFAULT 1,
  drinks_claimed INTEGER NOT NULL DEFAULT 0,
  seat_codes TEXT,                           -- ghế giữ cả ngày
  drink_claimed_at TEXT,                     -- lần nhận nước gần nhất
  points_awarded INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_co_date ON combo_orders(use_date, status);

CREATE TABLE IF NOT EXISTS fnb_items (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'DRINK' CHECK (category IN ('DRINK','FOOD','SNACK')),
  price INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','SOLD_OUT','HIDDEN')),
  stock INTEGER,
  description TEXT
);

CREATE TABLE IF NOT EXISTS fnb_orders (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  booking_id INTEGER REFERENCES bookings(id),
  user_id INTEGER REFERENCES users(id),
  customer_name TEXT,
  channel TEXT NOT NULL DEFAULT 'ONLINE' CHECK (channel IN ('ONLINE','COUNTER')),
  location_text TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN ('PENDING_PAYMENT','NEW','PREPARING','SERVED','CANCELLED','EXPIRED')),
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID','PAID','REFUND_DUE','REFUNDED')),
  subtotal INTEGER NOT NULL DEFAULT 0,
  delivery_fee INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  shift_id INTEGER,
  created_at TEXT NOT NULL,
  expires_at TEXT,
  served_at TEXT
);

CREATE TABLE IF NOT EXISTS fnb_order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES fnb_orders(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES fnb_items(id),
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shifts (
  id INTEGER PRIMARY KEY,
  staff_id INTEGER NOT NULL REFERENCES users(id),
  opened_at TEXT NOT NULL,
  closed_at TEXT,
  opening_cash INTEGER NOT NULL DEFAULT 0,
  expected_cash INTEGER,
  counted_cash INTEGER,
  difference INTEGER,
  note TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('BOOKING','EXTEND','COMBO','FNB','SURCHARGE')),
  ref_type TEXT NOT NULL CHECK (ref_type IN ('booking','combo_order','fnb_order')),
  ref_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  paid_amount INTEGER NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT 'SEPAY' CHECK (method IN ('SEPAY','CASH','SIMULATOR')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','UNDERPAID','PAID','EXPIRED','CANCELLED')),
  meta TEXT,
  created_by INTEGER REFERENCES users(id),
  shift_id INTEGER REFERENCES shifts(id),
  created_at TEXT NOT NULL,
  expires_at TEXT,
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_pay_ref ON payments(ref_type, ref_id);

CREATE TABLE IF NOT EXISTS bank_transactions (
  id INTEGER PRIMARY KEY,
  gateway_txn_id TEXT NOT NULL UNIQUE,
  gateway TEXT,
  amount INTEGER NOT NULL,
  content TEXT,
  code TEXT,
  reference_code TEXT,
  transfer_type TEXT,
  raw_json TEXT,
  payment_id INTEGER REFERENCES payments(id),
  status TEXT NOT NULL CHECK (status IN ('MATCHED','UNMATCHED','LATE','OVERPAID_DUP','IGNORED','RESOLVED')),
  note TEXT,
  resolved_by INTEGER REFERENCES users(id),
  resolved_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS refunds (
  id INTEGER PRIMARY KEY,
  ref_type TEXT NOT NULL,
  ref_id INTEGER NOT NULL,
  payment_id INTEGER REFERENCES payments(id),
  user_id INTEGER REFERENCES users(id),
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DUE' CHECK (status IN ('DUE','DONE','CANCELLED')),
  created_at TEXT NOT NULL,
  done_at TEXT,
  done_by INTEGER REFERENCES users(id),
  bank_ref TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS access_codes (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER REFERENCES bookings(id),
  combo_order_id INTEGER REFERENCES combo_orders(id),
  code TEXT NOT NULL UNIQUE,
  valid_from TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVOKED','EXPIRED')),
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  revoke_reason TEXT
);

CREATE TABLE IF NOT EXISTS checkin_logs (
  id INTEGER PRIMARY KEY,
  access_code_id INTEGER REFERENCES access_codes(id),
  booking_id INTEGER REFERENCES bookings(id),
  combo_order_id INTEGER REFERENCES combo_orders(id),
  action TEXT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('OK','DENIED')),
  reason TEXT,
  staff_id INTEGER REFERENCES users(id),
  device_id INTEGER,
  people INTEGER,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS iot_devices (
  id INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  name TEXT NOT NULL,
  device_key TEXT NOT NULL UNIQUE,
  last_seen_at TEXT,
  last_open_at TEXT
);

CREATE TABLE IF NOT EXISTS loyalty_transactions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  points INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('EARN','REVERSE','REDEEM','ADJUST')),
  ref TEXT,
  note TEXT,
  balance_after INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  status TEXT NOT NULL DEFAULT 'VISIBLE' CHECK (status IN ('VISIBLE','HIDDEN')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wishlist (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, room_id)
);

CREATE TABLE IF NOT EXISTS room_views (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  viewed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_nt_user ON notifications(user_id, read_at);

CREATE TABLE IF NOT EXISTS email_outbox (
  id INTEGER PRIMARY KEY,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'LOGGED',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  before_json TEXT,
  after_json TEXT,
  reason TEXT,
  ip TEXT,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_audit_at ON audit_logs(at);

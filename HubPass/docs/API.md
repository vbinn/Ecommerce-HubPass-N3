# Danh sách đường dẫn (route) và API

Ký hiệu quyền: 🌐 công khai · 👤 khách đăng nhập · 🧾 lễ tân/admin · 🍵 F&B/lễ tân/admin · 🔑 admin · 🔐 khóa API/thiết bị

## Công khai
| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/` | Trang chủ + bảng giờ hôm nay 🌐 |
| GET | `/rooms` | Tìm/lọc phòng (ngày, giờ, người, loại, tầng, giá, tiện ích, đánh giá, sắp xếp) 🌐 |
| GET | `/rooms/<id>` | Chi tiết phòng, lịch trống, đánh giá, phòng liên quan 🌐 |
| GET | `/combos`, `/menu`, `/location`, `/floor`, `/p/<slug>` | Combo, thực đơn, bản đồ, sơ đồ tầng, trang chính sách 🌐 |
| GET/POST | `/register`, `/login`, `/forgot`, `/reset/<token>` | Tài khoản 🌐 |
| GET | `/verify/<token>` | Xác minh email 🌐 |
| GET | `/healthz` | Kiểm tra sống 🌐 |

## API JSON
| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/quote?room&date&start&hours&people&scope&voucher` | Báo giá và kiểm tra còn trống 🌐 |
| GET | `/api/rooms/<id>/timeline?date=` | Các slot 30 phút trong ngày 🌐 |
| GET | `/api/rooms/<id>/seats?date&start&hours` | Sơ đồ ghế khu học chung: các bàn (`tables`: tên, loại, ghế), ghế đã có người, số suất còn lại. Bỏ `start` thì tính cho combo cả ngày 🌐 |
| GET | `/api/pay/<code>/status` | Trạng thái thanh toán (chủ đơn/nhân viên) 👤 |
| POST | `/webhooks/sepay` | Webhook SePay, header `Authorization: Apikey <KEY>`, idempotent theo `id` 🔐 |
| POST | `/api/iot/open` | Thiết bị cửa gửi `{device_key, code}` 🔐 |

## Khách hàng 👤
`/me`, `/me/profile`, `POST /me/password`, `/book` (GET giỏ đặt, POST tạo đơn giữ chỗ), `/pay/<code>`, `POST /pay/<code>/simulate` (chế độ dev),
`/me/bookings`, `/me/bookings/<code>`, `POST …/cancel|extend|reschedule|review|order`, `POST /combos/buy`, `/me/combos`, `/me/combos/<code>`, `POST …/cancel`,
`/me/membership`, `POST /me/membership/redeem`, `/me/notifications`, `/me/wishlist`, `POST /wishlist/<room_id>`.

## Nhân viên 🧾🍵
`/staff` (check-in, tra cứu), `POST /staff/checkin`, `/staff/booking/<code>` + `POST …/<checkin|checkout|noshow|reissue|extend|cancel|paycash>`, `/staff/walkin`, `/staff/board`,
`/staff/fnb` + `POST /staff/fnb/<id>/<advance|cancel>`, `/staff/pos`, `/staff/combos` + `POST …/<checkin|claim|checkout>` + `POST /staff/combos/sell`, `/staff/shift`, `/staff/door`.

## Quản trị 🔑
`/admin` (dashboard), CRUD: `/admin/{rooms,room_types,pricing_rules,closed_dates,promotions,vouchers,combos,fnb_items,membership_tiers}` (+ `/new`, `/<id>/edit`, `/<id>/archive`; riêng `combos` có thêm `/<id>/restore` để bán lại),
`/admin/bookings`, `/admin/combo-orders`, `/admin/users` (+ `/new`, `/<id>`), `/admin/payments`, `/admin/reconciliation`, `/admin/refunds`, `/admin/audit`,
`/admin/settings`, `/admin/reports`, `/admin/export/<payments|bookings|refunds>.csv`, `/admin/outbox`, `/admin/reviews`, `/admin/backup`.

# Giải thích 3 luồng chính (dùng cho Chương II và khi bảo vệ)

Quy định của GV yêu cầu giải thích ít nhất 3 luồng **Product, Cart, Checkout**. Với HubPass: **Phòng, Giỏ đặt, Thanh toán**. Mỗi luồng đi theo: giao diện → backend → CSDL → quay lại giao diện.

## 1. Luồng Phòng (Product)
1. Khách mở `/rooms` hoặc `/rooms/<id>` → `backend-node/src/routes/public.js` (`rooms`, `roomDetail`).
2. Lọc/sắp xếp bằng SQL tham số hóa trên `rooms ⋈ room_types`; với ngày giờ đã chọn, gọi `availability.isAvailable()` từng phòng.
3. Lịch trống trong ngày: JS (`static/js/booking.js`) gọi `GET /api/rooms/<id>/timeline` → `availability.timeline()` trả các slot 30 phút `free/busy/past`.
4. Báo giá: `GET /api/quote` → `pricing.quote()` (đơn giá × hệ số khung giờ → ưu đãi → voucher).
5. Hiển thị đánh giá (`reviews`), phòng liên quan, ghi `room_views` (đã xem).

## 2. Luồng Giỏ đặt (Cart)
1. `GET /book?room&date&start&hours&people` (`book` trong `routes/customer.js`) → trang xác nhận: tóm tắt, chọn đồ ăn kèm, nhập voucher, tổng tiền cập nhật trực tiếp bằng JS.
2. `POST /book` → `bookings.createHold()` trong **một transaction `BEGIN IMMEDIATE`**:
   - `jobs.expirePending()` dọn đơn quá hạn →
   - `availability.validateWindow()` (giờ mở cửa, bước 30 phút, tối thiểu/tối đa, đặt trước) →
   - `availability.checkAvailable()` (chống trùng lịch, tính cả đơn đang giữ chỗ + đệm 10 phút; phòng 100 chỗ trừ cả ghế combo đang giữ) →
   - `pricing.quote()` + `vouchers.validate()` (6 điều kiện) →
   - `INSERT bookings (PENDING_PAYMENT, expires_at = bây giờ + 10 phút)`, `voucher_usages RESERVED`, `fnb_orders` kèm theo, `payments (PENDING)`.
3. Hai người đặt cùng lúc: SQLite khóa ghi, người thứ hai thấy đơn của người thứ nhất và nhận `ConflictError` (xem test “hai khách cùng đặt một giờ” trong `backend-node/test/hubpass.test.js`).

## 3. Luồng Thanh toán (Checkout)
1. Chuyển tới `/pay/<mã>` (`routes/pay.js`): hiển thị QR SePay (`https://qr.sepay.vn/img?acc&bank&amount&des=<mã>`), đếm ngược giữ chỗ, trang tự hỏi `GET /api/pay/<mã>/status` mỗi 3 giây.
2. Khách chuyển khoản; SePay gọi `POST /webhooks/sepay`:
   - kiểm tra header `Authorization: Apikey …` (so sánh an toàn, sai → 401);
   - `payments.handleSepay()` trong transaction: ghi `bank_transactions` theo `id` (trùng → bỏ qua, idempotent);
   - tìm khoản thanh toán theo mã đơn (trường `code` hoặc tách từ `content`);
   - `addFunds()`: đủ → `PAID` và gọi `bookings.onBookingPaid()` (đơn `CONFIRMED`, cấp mã + QR, gửi email); thiếu → `UNDERPAID`; thừa → `PAID` + tạo `refunds` phần dư; đến muộn → `LATE`; không khớp → `UNMATCHED`.
3. Không có SePay thật khi phát triển: nút **mô phỏng** trên trang thanh toán gọi đúng `handleSepay()` với payload cùng định dạng.
4. Sau khi thanh toán: vé QR ở `/me/bookings/<mã>`; check-in ở `/staff` hoặc cửa IoT (`access.checkIn()`), check-out tính phụ phí quá giờ và cộng điểm.

## Vòng đời tiền (để trả lời câu hỏi "tiền đi đâu")
`PENDING_PAYMENT` → (webhook khớp) `CONFIRMED/PAID` → hủy → `refunds DUE` → admin chuyển khoản và nhập mã giao dịch → `REFUNDED`.

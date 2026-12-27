-- HubPass: bộ truy vấn dùng trong DBeaver (SQLite).
-- Đặt con trỏ vào một câu rồi bấm Ctrl+Enter để chạy riêng câu đó.
-- Mục 1 đến 9 chỉ ĐỌC. Mục 10 có GHI, đang để trong chú thích.
-- Thời gian trong CSDL là UTC, nên khi xem phải cộng 7 giờ: datetime(cot, '+7 hours').

-- 1. Đơn đặt phòng kèm khách, phòng, giờ Việt Nam
SELECT b.code AS ma_don, b.customer_name AS khach, r.name AS phong, t.name AS loai_phong,
       datetime(b.start_at, '+7 hours') AS bat_dau, datetime(b.end_at, '+7 hours') AS ket_thuc,
       b.total_amount AS tong_tien, b.status, b.payment_status
FROM bookings b
JOIN rooms r ON r.id = b.room_id
JOIN room_types t ON t.id = r.type_id
ORDER BY b.start_at DESC
LIMIT 100;

-- 2. Phòng và đơn giá
SELECT r.name AS phong, r.floor AS tang, r.capacity AS suc_chua, r.status,
       t.name AS loai_phong, t.booking_mode AS cach_dat, t.price_per_hour AS gia_moi_gio
FROM rooms r JOIN room_types t ON t.id = r.type_id
ORDER BY r.floor, r.name;

-- 3. Phòng riêng còn trống trong một khung giờ (sửa 2 mốc giờ Việt Nam ở dòng đầu, đã tính 10 phút dọn phòng)
WITH kg AS (SELECT datetime('2026-12-25 09:00:00', '-7 hours') AS s, datetime('2026-12-25 11:00:00', '-7 hours') AS e)
SELECT r.name AS phong, r.capacity AS suc_chua, t.price_per_hour AS gia_moi_gio
FROM rooms r JOIN room_types t ON t.id = r.type_id CROSS JOIN kg
WHERE r.status = 'ACTIVE' AND t.booking_mode = 'EXCLUSIVE'
  AND NOT EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.room_id = r.id
      AND (b.status IN ('CONFIRMED', 'IN_USE') OR (b.status = 'PENDING_PAYMENT' AND b.expires_at > datetime('now')))
      AND b.start_at < datetime(kg.e, '+10 minutes')
      AND CASE WHEN b.pending_end_at IS NOT NULL AND b.pending_expires_at > datetime('now')
               THEN b.pending_end_at ELSE b.end_at END > datetime(kg.s, '-10 minutes'))
ORDER BY r.capacity, r.name;

-- 4. Kiểm tra trùng lịch ở phòng riêng: kết quả đúng là 0 dòng
SELECT r.name AS phong, a.code AS don_1, b.code AS don_2,
       datetime(a.start_at, '+7 hours') AS bat_dau_1, datetime(b.start_at, '+7 hours') AS bat_dau_2
FROM bookings a
JOIN bookings b ON b.room_id = a.room_id AND b.id > a.id AND a.start_at < b.end_at AND b.start_at < a.end_at
JOIN rooms r ON r.id = a.room_id
JOIN room_types t ON t.id = r.type_id
WHERE t.booking_mode = 'EXCLUSIVE'
  AND a.status IN ('CONFIRMED', 'IN_USE', 'COMPLETED') AND b.status IN ('CONFIRMED', 'IN_USE', 'COMPLETED');

-- 5. Tiền thu theo ngày thanh toán (chưa trừ hoàn tiền)
SELECT date(paid_at, '+7 hours') AS ngay, COUNT(*) AS so_khoan, SUM(paid_amount) AS tien_thu
FROM payments WHERE status = 'PAID'
GROUP BY date(paid_at, '+7 hours') ORDER BY ngay DESC;

-- 6. Loại phòng được đặt nhiều
SELECT t.name AS loai_phong, COUNT(*) AS so_don, SUM(b.total_amount) AS tong_tien
FROM bookings b JOIN rooms r ON r.id = b.room_id JOIN room_types t ON t.id = r.type_id
WHERE b.status IN ('CONFIRMED', 'IN_USE', 'COMPLETED')
GROUP BY t.id, t.name ORDER BY so_don DESC;

-- 7. Khách hàng, điểm và số đơn (không lấy mật khẩu)
SELECT u.full_name AS khach, u.email, u.member_code AS ma_thanh_vien, u.points AS diem, u.total_spent AS tong_chi,
       COUNT(b.id) AS so_don
FROM users u LEFT JOIN bookings b ON b.user_id = u.id
WHERE u.role = 'CUSTOMER' GROUP BY u.id ORDER BY u.total_spent DESC;

-- 8. Giao dịch ngân hàng cần đối soát và khoản hoàn tiền đang chờ
SELECT 'Giao dịch' AS loai, code AS ma, amount AS so_tien, status, note AS ghi_chu, datetime(created_at, '+7 hours') AS luc
FROM bank_transactions WHERE status IN ('UNMATCHED', 'LATE')
UNION ALL
SELECT 'Hoàn tiền', ref_type || ' #' || ref_id, amount, status, reason, datetime(created_at, '+7 hours')
FROM refunds WHERE status = 'DUE'
ORDER BY luc DESC;

-- 9. Nhật ký ra vào
SELECT datetime(l.at, '+7 hours') AS luc, b.code AS ma_don, r.name AS phong, l.action, l.result, l.reason
FROM checkin_logs l LEFT JOIN bookings b ON b.id = l.booking_id LEFT JOIN rooms r ON r.id = b.room_id
ORDER BY l.id DESC LIMIT 100;

-- 10. Ví dụ GHI dữ liệu: bôi đen phần bên trong (bỏ dấu chú thích) rồi chạy. Nhớ bật PRAGMA trước.
/*
PRAGMA foreign_keys = ON;
UPDATE room_types SET price_per_hour = 50000 WHERE name = 'Phòng đôi 2 người';
INSERT INTO fnb_items (name, category, price, status, stock) VALUES ('Trà chanh', 'DRINK', 25000, 'AVAILABLE', 50);
UPDATE rooms SET status = 'MAINTENANCE' WHERE name = 'Phòng đơn 8';
*/

# Bảo mật: rủi ro, biện pháp, cách kiểm chứng

Bảng này dùng cho Chương IV của báo cáo. Cột "Minh chứng" là test tự động có sẵn; nhóm nên **tự thử thủ công** thêm và chụp ảnh có ngày giờ.

| Rủi ro | Biện pháp trong mã | Minh chứng (`backend-node/test/hubpass.test.js`) |
|---|---|---|
| SQL Injection | Mọi truy vấn dùng tham số `?` (`backend-node/src/db.js`); tên cột trong CRUD admin lấy từ danh sách cố định | “header an toàn… dữ liệu xấu không làm hỏng trang” |
| XSS | Nunjucks tự escape; CSP chỉ cho script từ `'self'`, không dùng script/handler nội tuyến; chỉ dev-link được render HTML | “đặt → webhook SePay → vé QR…” (đánh giá chứa `<script>`), “đăng ký, xác minh email…” |
| CSRF | Token theo phiên cho mọi POST; bắt buộc có token (đã sửa lỗi "rỗng khớp rỗng" do test phát hiện); cookie `SameSite=Lax` | “POST thiếu hoặc sai CSRF bị chặn” |
| IDOR | Chủ đơn mới xem/sửa đơn, thanh toán, mã QR của mình; trả 404 để không lộ sự tồn tại | “không xem hay sửa được đơn của người khác” |
| Phân quyền | `requireRoles` ở backend cho 4 vai trò; ma trận kiểm thử | “phân quyền theo vai trò” |
| Dò mật khẩu | Khóa tài khoản 5 phút sau 5 lần sai liên tiếp, ghi `auth.temporary_lock`, giới hạn theo IP, thông báo lỗi chung và đổi phiên khi đăng nhập | “khóa tạm sau 5 lần sai mật khẩu, giới hạn theo IP” |
| Sửa hồ sơ trái phép (F02) | Dùng ID từ phiên đăng nhập, chỉ cập nhật họ tên và số điện thoại đã kiểm tra theo F01. Giữ nguyên email và mã thành viên. Ghi `auth.update_profile` khi lưu thành công, không ghi giá trị hồ sơ. | “chuẩn hóa hồ sơ, giữ email và chỉ ghi audit khi lưu thành công” |
| Đổi mật khẩu (F02) | Kiểm tra mật khẩu hiện tại, từ chối mật khẩu mới trùng, yếu hoặc không khớp xác nhận. Ghi `auth.change_password` khi thành công, không ghi mật khẩu. | “kiểm tra mật khẩu cũ, trùng, độ mạnh và xác nhận trước khi đổi” |
| Xác minh email (F02) | Email chỉ đọc. Gửi lại liên kết cho tài khoản đang đăng nhập qua POST có CSRF. | “hiển thị trạng thái email và gửi lại xác minh qua form riêng”. Đã kiểm tra `email_outbox`, chưa xác minh việc nhận email thực tế qua SMTP. |
| Lưu mật khẩu | Băm bằng scrypt (`node:crypto`), muối ngẫu nhiên | “đọc được mật khẩu do bản Python (werkzeug) tạo” |
| Open redirect | `safeNext()` chỉ nhận đường dẫn nội bộ | “không chuyển hướng ra ngoài, cookie giả bị bỏ qua” |
| Webhook giả mạo/lặp | Kiểm tra API Key bằng `crypto.timingSafeEqual`; `id` giao dịch là duy nhất; kiểm tra số tiền và mã đơn | “webhook và cửa IoT cần khóa riêng”, “thiếu tiền, thừa tiền, chuyển trùng” |
| Dò mã QR | Mã 8 ký tự ngẫu nhiên (`crypto.randomInt`), khóa tạm sau 5 lần quét sai trong 10 phút, nhật ký mọi lần quét | Chưa có test Node, cần thử tay |
| Bí mật | `.env` ngoài Git, `instance/` ngoài Git; khóa SePay không hiển thị ở trang nào | Chưa có test Node, cần thử tay |
| Validation | Kiểm tra ở backend: ngày/giờ, số người, tiền, voucher, form admin | “tạo voucher, chặn mã trùng…”, “đổi cấu hình có kiểm tra…”, “đăng ký, xác minh email…” |
| Trùng lịch (đồng thời) | Transaction `BEGIN IMMEDIATE` | “hai khách cùng đặt một giờ: chỉ một người giữ được chỗ” |
| Truy vết | `audit_logs` cho hủy/hoàn tiền/đối soát/đổi cấu hình/cấp lại mã | “đổi cấu hình có kiểm tra và ghi nhật ký” (các thao tác khác cần thử tay) |

## Chưa làm / cần nhóm cân nhắc
- Chạy sau HTTPS và đặt `COOKIE_SECURE=1` khi triển khai thật.
- Giới hạn tốc độ theo IP đang lưu trong bộ nhớ (mất khi khởi động lại, không chia sẻ giữa nhiều tiến trình). Khi chạy nhiều worker nên chuyển sang Redis hoặc CSDL.
- Chưa có xác thực hai lớp, chưa quét lỗ hổng phụ thuộc định kỳ (`npm audit`), chưa kiểm thử xâm nhập chuyên nghiệp.

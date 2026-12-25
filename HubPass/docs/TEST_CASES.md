# Danh sách test tự động

Tổng cộng **28** test trong `backend-node/test/hubpass.test.js`. Chạy `npm test` trong thư mục `backend-node`. Kết quả sau khi hoàn thiện F02 là **28/28 PASS**. File `docs/TEST_RESULTS.txt` lưu kết quả lần chạy trước với 23 test.

Bản Python trước đây có 136 test nhỏ hơn, phủ nhiều trường hợp hơn (hạn mức phòng 100 chỗ, phụ phí quá giờ, đối soát…). Khi sửa các phần này, hãy viết thêm test.

| # | Nhóm | Test |
|---|---|---|
| 1 | Hàm nền | làm tròn, định dạng tiền và JSON giống bản Python |
| 2 | Hàm nền | đọc được mật khẩu do bản Python (werkzeug) tạo |
| 3 | Hàm nền | mã QR có kích thước đúng và từ chối nội dung quá dài |
| 4 | Đặt phòng | đặt → webhook SePay → vé QR → check-in → check-out → đánh giá |
| 5 | Đặt phòng | hai khách cùng đặt một giờ: chỉ một người giữ được chỗ |
| 6 | Đặt phòng | đơn không trả tiền tự hết hạn và nhả phòng |
| 7 | Đặt phòng | hủy sớm hoàn 100%, hủy sát giờ hoàn 50% |
| 8 | Đặt phòng | thiếu tiền, thừa tiền, chuyển trùng |
| 9 | Đặt phòng | khách vãng lai trả tiền mặt phải mở ca trước |
| 10 | Đặt phòng | mua combo, nhận nước một lần, check-in/out |
| 11 | Bảo mật | POST thiếu hoặc sai CSRF bị chặn |
| 12 | Bảo mật | webhook và cửa IoT cần khóa riêng |
| 13 | Bảo mật | phân quyền theo vai trò |
| 14 | Bảo mật | không xem hay sửa được đơn của người khác |
| 15 | Bảo mật | khóa tạm sau 5 lần sai mật khẩu, giới hạn theo IP |
| 16 | Bảo mật | không chuyển hướng ra ngoài, cookie giả bị bỏ qua |
| 17 | Bảo mật | header an toàn, cookie HttpOnly, dữ liệu xấu không làm hỏng trang |
| 18 | Bảo mật | đăng ký, xác minh email rồi mới đặt được; đặt lại mật khẩu |
| 19 | Quản trị | mọi trang quản trị và nhân viên đều mở được |
| 20 | Quản trị | tạo voucher, chặn mã trùng và thời gian sai |
| 21 | Quản trị | đổi cấu hình có kiểm tra và ghi nhật ký |
| 22 | Quản trị | xuất CSV và tải bản sao lưu |
| 23 | Quản trị | mô phỏng thanh toán tắt được khi chạy thật |
| 24 | Bảo mật | đăng ký kiểm tra email, tên miền và số điện thoại Việt Nam bắt buộc |
| 25 | Bảo mật | đăng ký kiểm tra họ tên, mật khẩu, email trùng và giữ tên miền riêng |
| 26 | Hồ sơ F02 | chuẩn hóa hồ sơ, giữ email và chỉ ghi audit khi lưu thành công |
| 27 | Hồ sơ F02 | hiển thị trạng thái email và gửi lại xác minh qua form riêng |
| 28 | Hồ sơ F02 | kiểm tra mật khẩu cũ, trùng, độ mạnh và xác nhận trước khi đổi |

Test 27 kiểm tra số bản ghi trong `email_outbox` tăng thêm một sau khi gửi lại email xác minh. Chưa xác minh việc nhận email thực tế qua SMTP.

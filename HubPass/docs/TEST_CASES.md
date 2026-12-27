# Danh sách test tự động

Tổng cộng **32** test trong `backend-node/test/hubpass.test.js`. Chạy: `npm test` trong thư mục `backend-node`. Kết quả đã chạy: `docs/TEST_RESULTS.txt`.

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
| 24 | Đặt phòng | combo theo giờ: đủ số ly, báo quá giờ, không bán khi sát giờ đóng cửa |
| 25 | Đặt phòng | ưu đãi combo tăng theo số giờ và hiện trên trang bán |
| 26 | Đặt phòng | CSDL bản cũ được thêm cột combo, giữ dữ liệu |
| 27 | Chọn ghế | giữ đúng ghế đã chọn, không cho trùng giữa đặt giờ và combo |
| 28 | Chọn ghế | tự xếp ghế liền nhau, từ chối ghế sai |
| 29 | Chọn ghế | hủy thì nhả ghế, đổi lịch và gia hạn xử lý ghế bận |
| 30 | Chọn ghế | sơ đồ không lộ thông tin khách, nhân viên chọn ghế tại quầy |
| 31 | Chọn ghế | mặt bằng đủ 100 ghế, đơn mang mã ghế sơ đồ cũ vẫn được chừa chỗ |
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
| 32 | Quản trị | quản lý combo: thêm, sửa, ẩn, bán lại; đơn đã mua không đổi |
| 21 | Quản trị | đổi cấu hình có kiểm tra và ghi nhật ký |
| 22 | Quản trị | xuất CSV và tải bản sao lưu |
| 23 | Quản trị | mô phỏng thanh toán tắt được khi chạy thật |

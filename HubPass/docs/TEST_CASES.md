# Danh sách test tự động

**Kết quả ngày 28/12/2026 tại `a495c1d`** – Chạy `npm.cmd test` trong `backend-node` đạt **75/75 PASS**, 8 nhóm, 0 lỗi, 0 bỏ qua.

Trong `backend-node/test/`, các test 1–51 và 74–75 thuộc `hubpass.test.js`, 52–64 thuộc `authorization.test.js`, 65–73 thuộc `notifications.test.js`. File `docs/TEST_RESULTS.txt` lưu kết quả cũ với 23 test.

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
| 29 | SePay F13 | ký đúng dữ liệu đơn, kiểm tra chủ đơn và không xác nhận thanh toán chỉ từ URL trả về |
| 30 | SePay F13 | VietQR và Checkout dùng chung thời hạn, mã và số tiền còn thiếu |
| 31 | SePay F13 | chọn phương thức còn khả dụng khi thiếu cấu hình, không hiện QR giả |
| 32 | SePay F13 | Webhook đến muộn trước khi tác vụ nền chạy không cấp vé hoặc cho trả lại |
| 33 | SePay F13 | kiểm tra số tiền, tài khoản nhận, chiều giao dịch và mã mâu thuẫn |
| 34 | SePay F13 | IPN và Webhook cùng UUID không cộng tiền hoặc tạo yêu cầu hoàn trùng |
| 35 | SePay F13 | kiểm tra quyền xem vé, trạng thái thanh toán và hiệu lực mã |
| 36 | SePay F13 | hiển thị vé khi IPN đến trước lúc khách quay lại |
| 37 | SePay F13 | chờ xác minh khi khách quay lại trước IPN, chuyển đúng trang vé sau IPN lặp |
| 38 | SePay F13 | thông báo khi chờ lâu và tiếp tục kiểm tra đến khi nhận trạng thái đã trả |
| 39 | SePay F13 | hủy, lỗi hoặc hết hạn không cấp vé |
| 40 | SePay F13 | REST xác minh thành công, IPN cùng UUID không ghi nhận lần hai |
| 41 | SePay F13 | REST từ chối dữ liệu sai và không ghi đè IPN đến trước |
| 42 | SePay F13 | kiểm tra xác thực IPN độc lập |
| 43 | SePay F13 | ghi nhận IPN một lần khi thông tin khách là `null` |
| 44 | SePay F13 | ghi nhận IPN một lần khi thiếu trường thông tin khách |
| 45 | SePay F13 | từ chối IPN có thông tin khách sai kiểu |
| 46 | SePay F13 | Webhook gửi lại cùng mã giao dịch với IPN không xác nhận hai lần |
| 47 | SePay F13 | hoàn tác khi ghi sổ thất bại và cho phép gửi lại |
| 48 | SePay F13 | từ chối thông báo giao dịch không hợp lệ |
| 49 | SePay F13 | ghi nhận chuyển thiếu, chuyển bù và yêu cầu hoàn phần thừa |
| 50 | SePay F13 | ghi nhận IPN đến sau hạn giữ chỗ để đối soát |
| 51 | Đặt phòng | thanh toán đồ ăn không hiển thị vé phòng |
| 52–61 | Phân quyền F03 | Mỗi vai trò và khách chưa đăng nhập có 2 test kiểm tra GET và menu, POST với CSRF hợp lệ. Thao tác bị từ chối không làm thay đổi dữ liệu. |
| 62 | Phân quyền F03 | Chống IDOR trên danh sách, chi tiết đơn phòng và combo, vé và thanh toán của khách khác |
| 63 | Phân quyền F03 | Khóa đăng nhập tạm thời hết hiệu lực sau 5 phút |
| 64 | Phân quyền F03 | Khi Admin khóa tài khoản, phiên cũ mất quyền truy cập và tài khoản không tự mở sau 5 phút |
| 65–66 | Thông báo F32 | VietQR chỉ xác nhận một lần khi đủ tiền, thông báo combo dẫn đến đúng đơn |
| 67–71 | Nhắc lịch F32 | Nhắc đúng mốc, không gửi trùng khi chạy lại, bỏ qua đơn không hợp lệ và theo giờ mới sau đổi lịch hoặc gia hạn |
| 72–73 | Thông báo F32 | Chỉ báo thanh toán phụ phí sau khi thu tiền, kiểm tra số chưa đọc và quyền xem, đánh dấu đã đọc |
| 74 | SePay F13 | QR dùng VA, kiểm tra tài khoản gốc và VA, đọc mã từ nội dung khi trường mã trống, từ chối sai tài khoản và chống ghi nhận trùng |
| 75 | SePay F13 | Khi không cấu hình VA, QR dùng tài khoản gốc, Webhook không cần tài khoản ảo và chỉ ghi nhận một lần |

Test 27 kiểm tra số bản ghi trong `email_outbox` tăng thêm một sau khi gửi lại email xác minh. Chưa xác minh việc nhận email thực tế qua SMTP.

## F03 – Kết quả kiểm thử

- **Tự động:** bổ sung 13 test. Đã kiểm tra đơn mới thuộc đúng người đặt, chuyển hướng đến đúng trang thanh toán và cả hai danh sách trả HTTP 200 nhưng chỉ chủ sở hữu thấy mã đơn.
- **Chrome:** đã kiểm tra menu, nút thao tác và điều hướng tài khoản của cả 4 vai trò.

## F13 – Kết quả kiểm thử

- **Tự động trên CSDL tạm:** cả hai test Webhook có và không có VA đều đạt. Các giao dịch được mô phỏng, không gọi SePay thật.
- **Tích hợp SePay Test Mode:** Võ Thị Minh Tùng xác nhận VietQR hiển thị với VA giả lập và Webhook trả HTTP 200 OK. Chưa có minh chứng giao dịch Checkout Sandbox từ đầu đến cuối hoặc nghiệm thu độc lập. Chưa ghi nhận kiểm thử Live hay chuyển tiền thật.

## F32 – Kết quả kiểm thử

- **Tự động:** 9/9 test đạt trên CSDL tạm với thời gian giả lập. Test IPN của F13 cũng xác nhận gửi lại cùng giao dịch chỉ tạo một thông báo cho chủ đơn.
- **Chrome:** kiểm tra chuông, số chưa đọc, trạng thái và liên kết đến đơn ở chiều rộng 375 px và 1366 px. Chưa kiểm thử gửi email thật qua SMTP.

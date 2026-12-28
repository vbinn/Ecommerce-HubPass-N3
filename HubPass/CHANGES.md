# CHANGES – 28/12/2026: F32 – Thông báo và nhắc lịch

- Sau khi backend xác nhận thanh toán, khách nhận thông báo kèm mã đơn và liên kết xem chi tiết. Chuông hiển thị số chưa đọc, khách có thể đánh dấu từng thông báo hoặc tất cả.
- Nhắc trước giờ bắt đầu 2 giờ và 15 phút, trước giờ kết thúc 10 phút nếu khách đã check-in. Khi đổi lịch hoặc gia hạn thành công, hệ thống dùng giờ mới, tránh gửi trùng và bỏ qua đơn không đủ điều kiện.

---

# CHANGES – 28/12/2026: F03 – Phân quyền người dùng

- Chỉ `CUSTOMER` và `ADMIN` được đặt phòng và mua combo trực tuyến.
- `RECEPTION` được xem hàng đợi F&B và bán tại quầy. Chỉ `FNB_STAFF` và `ADMIN` được chuyển trạng thái hoặc hủy đơn trong hàng đợi.
- Đồng bộ menu, nút thao tác và điều hướng tài khoản với quyền truy cập ở backend.

---

# CHANGES – 28/12/2026: F13 – Tích hợp thanh toán SePay

- Checkout tự điều chỉnh theo kích thước màn hình. Khách chọn VietQR động hoặc SePay Checkout Sandbox mà không tạo đơn mới hay đặt lại thời gian giữ chỗ.
- VietQR dùng số tiền còn phải trả và mã thanh toán của từng đơn. Bổ sung cấu hình mẫu cho tài khoản ảo (VA) trong SePay Test Mode.
- Backend xác thực Webhook/IPN, đối chiếu tài khoản nhận, mã và số tiền theo từng phương thức, ngăn ghi nhận trùng. Sau khi xác nhận thanh toán, hệ thống tự chuyển đến trang kết quả và hiển thị vé QR check-in cho đơn đặt phòng hợp lệ.
- Rút gọn thông báo khi chuyển thiếu hoặc thừa, giữ nguyên quy tắc đối soát và hoàn tiền.
- Bổ sung hai test Webhook cho cả hai trường hợp có và không cấu hình VA.

---

# CHANGES – 25/12/2026: F02 – Quản lý thông tin cá nhân

- Hồ sơ dùng chung với F01 quy tắc kiểm tra họ tên và số điện thoại Việt Nam bắt buộc. Email chỉ đọc, bên dưới hiển thị trạng thái xác minh và liên kết gửi lại nếu chưa xác minh.
- Đổi mật khẩu yêu cầu đúng mật khẩu hiện tại, mật khẩu mới đủ mạnh, khác mật khẩu cũ và khớp với phần nhập lại.
- Giữ bố cục hai khối, thêm hướng dẫn mật khẩu, nút hiện/ẩn độc lập cho ba ô và thông báo tại từng biểu mẫu.
- Ghi `auth.update_profile` khi lưu hồ sơ và `auth.change_password` khi đổi mật khẩu thành công.
- Bổ sung 3 test F02. Kết quả chung đạt **28/28 PASS**. Đã kiểm tra gửi lại email xác minh qua `email_outbox`, chưa xác minh việc nhận email thực tế qua SMTP.

---

# CHANGES – 24/12/2026: chuyển backend sang Node.js

- Backend mới ở `backend-node/` (Express + `node:sqlite`). Giao diện, cấu trúc CSDL, quy tắc nghiệp vụ và `.env` giữ nguyên; CSDL cũ dùng tiếp được.
- Đã bỏ toàn bộ mã Python: `run.py`, `requirements.txt`, `scripts/`, `tests/`, các file `.py` trong `hubpass/`. Bảng đối chiếu file cũ – mới: `backend-node/README.md`.
- Trước khi bỏ, hai backend được chạy song song với cùng 670 thao tác và cho kết quả giống nhau.
- Kiểm thử: 23 test (`npm test`), ít hơn bộ 136 test Python cũ.

Phần dưới là nhật ký của bản Python, giữ lại để tham khảo; tên file `.py` trong đó không còn trong dự án.

---

# CHANGES – 23/12/2026

Figma: https://www.figma.com/design/CDpQsmf92HgqDr0iprSnSW

## Lỗi nghiệp vụ đã sửa
| Lỗi | Hậu quả | Chỗ sửa |
|---|---|---|
| Hủy, check-out hoặc vắng mặt khi đang có khoản gia hạn chờ thanh toán | QR gia hạn cũ vẫn nhận tiền, tiền cộng vào đơn đã kết thúc, không tạo hoàn tiền | `services/bookings.py::close_pending_extension`, `services/access.py::check_out` |
| Chuyển thiếu tiền gia hạn | Cả đơn bị đổi thành "Thanh toán thiếu", khách đã trả đủ tiền phòng vẫn không check-in được | `services/payments.py::add_funds` |
| Đổi lịch khi đang chờ thanh toán gia hạn | Trả tiền gia hạn xong, giờ kết thúc bị ghi về giờ của lịch cũ | `services/bookings.py::reschedule` |
| Khôi phục đơn hết hạn có voucher | Lượt dùng voucher không bị trừ, khách dùng lại được | `services/vouchers.py::reclaim`, `bookings.py`, `combos.py` |
| Trang thanh toán không làm mới khi nhận thiếu tiền | QR vẫn ghi số tiền ban đầu, khách dễ chuyển thừa | `static/js/pay.js`, `templates/pay/pay.html` |
| Báo giá lỗi ở trang xác nhận | Bảng tiền bị xóa, các lần tính sau báo lỗi JavaScript | `static/js/booking.js`, `templates/customer/book.html` |
| Lọc tiện ích so khớp một phần | Chọn "màn hình" ra cả "màn hình lớn", "wifi" ra "wifi mạnh" | `blueprints/public.py::rooms` |
| Header webhook có ký tự không phải ASCII | Trả lỗi 500 thay vì 401 | `blueprints/pay.py`, `security.py` |

## Giao diện
- Bảng giờ trang chủ: ô bấm được kèm ngày giờ; gần giờ đóng cửa thì hiện ngày mai.
- Điện thoại: khung chọn giờ nằm trên phần giới thiệu; hết tràn ngang ở Thẻ thành viên; trang Đăng nhập có lề; bảng nhiều cột cuộn ngang.
- "Lối tắt" ở trang Tài khoản hết dính chữ; menu quản trị trên máy tính không còn bị cắt.
- Ngày hiển thị dạng dd/mm/yyyy; bộ lọc tầng lấy từ dữ liệu; nút phân trang mã hóa đúng tham số.
- Màu ok, warn, bad đậm hơn để chữ trên nhãn đạt tương phản tối thiểu 4,5:1 (trước đó 3,4 đến 4,2).

## Kiểm tra
Thêm `tests/test_regressions.py` (12 test). Toàn bộ 134 test đạt. Không đổi cấu trúc CSDL.

## Bổ sung: DBeaver
Thêm `docs/DBEAVER.md` và `database/dbeaver_queries.sql`. Không đổi cấu trúc CSDL.

Sửa `hubpass/seed.py`: dữ liệu mẫu có đơn trùng giờ cùng phòng. Muốn có dữ liệu mẫu mới, chạy `python scripts/reset_db.py` (xóa dữ liệu hiện có). Thêm 2 test, tổng 136.

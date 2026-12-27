# Danh sách test tự động

Tổng cộng **23** test trong `backend-node/test/hubpass.test.js`. Chạy: `npm test` trong thư mục `backend-node`. Kết quả đã chạy: `docs/TEST_RESULTS.txt`.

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

## F14

**Sinh mã xác thực cho booking** · Cao Thị Kim Mẫn · [Issue #7](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/7) · [Mã kiểm thử](../backend-node/test/access.test.js)

Ngày 27/12/2026, Codex chạy `npm test` tại `HubPass/backend-node` trên nhánh `feature/smart-access`, commit `1890a39`. Cả 28 test đều đạt (24 test có sẵn và 4 test F14), không lỗi, không bỏ qua. Mỗi ca F14 dùng một bản SQLite tạm riêng và tạo booking qua `POST /book`. SA02–SA04 mô phỏng `POST /webhooks/sepay` trên máy cục bộ.

| Ca | Commit | Thao tác | Kết quả đã kiểm chứng | Đánh giá |
|---|---|---|---|---|
| SA01 | [`cfeb309`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/cfeb309) | Đặt phòng, chưa gửi webhook | Đơn `PENDING_PAYMENT`, thanh toán `UNPAID`, không có mã | Đạt |
| SA02 | [`57c5784`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/57c5784) | Chuyển thiếu 1 đồng | Đơn vẫn `PENDING_PAYMENT`. Webhook và trạng thái thanh toán ở cả hai bảng đều là `UNDERPAID`. Không có mã | Đạt |
| SA03 | [`62bdf3b`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/62bdf3b) | Chuyển đúng số tiền của đơn | Webhook trả `PAID`, đơn `CONFIRMED` và `PAID`, có đúng một mã `ACTIVE` gồm 8 ký tự hợp lệ | Đạt |
| SA04 | [`1890a39`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/1890a39) | Gửi hai lần cùng webhook thanh toán đủ, cùng ID | Lần đầu `PAID`, lần sau `DUPLICATE`. Vẫn chỉ một mã, giữ nguyên ID, nội dung và trạng thái `ACTIVE`. `paid_amount` trong `payments` và `bookings` chỉ tính một lần | Đạt |

**Đối chiếu [F14](../../REQUIREMENTS.md#L62)** · SA01–SA02 xác nhận đơn chưa thanh toán đủ không có bản ghi trong `access_codes`. SA03–SA04 xác nhận mỗi đơn đã thanh toán có đúng một mã ngay cả khi webhook gửi lặp. [Hàm cấp mã](../backend-node/src/services/access.js#L22-L36) gọi [`genCode()`](../backend-node/src/services/common.js#L14) dùng `crypto.randomInt()` và kiểm tra trùng trước khi lưu. SA03 kiểm tra định dạng mã, còn cơ chế sinh ngẫu nhiên được đối chiếu qua mã nguồn.

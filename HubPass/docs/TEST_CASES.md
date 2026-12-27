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

## F15

**Mã QR xác thực trên vé đặt phòng** · Cao Thị Kim Mẫn · [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · [Mã kiểm thử](../backend-node/test/access.test.js#L179)

Ngày 27/12/2026, Codex chạy lại `npm test` trong `HubPass/backend-node` tại `acc3b56` trên nhánh `feature/smart-access`. Kết quả đạt **34/34**, gồm 10 ca Smart Access, trong đó có 6 ca F15. Không có ca lỗi, bị hủy hoặc bỏ qua. Các ca dùng SQLite tạm và mô phỏng thanh toán.

| Ca | Commit | Thao tác | Kết quả thực tế | Đánh giá |
|---|---|---|---|---|
| SA05 | [`6da0de3`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/6da0de3) | Giải mã SVG trên vé đã thanh toán | Nội dung đọc từ các ô QR khớp `HUBPASS:<code>` của mã `ACTIVE` trong SQLite. | Đạt |
| SA06 | [`2bd2113`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/2bd2113) | Mở vé chưa thanh toán | Chủ đơn nhận HTTP 200 và thấy liên kết thanh toán. Vùng vé không có QR truy cập, mã chữ hay tiền tố `HUBPASS:`. | Đạt |
| SA07 | [`97f44ac`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/97f44ac) | Mở vé sau khi trả đủ | Đơn `CONFIRMED`/`PAID`. Chủ đơn nhận HTTP 200. Mã chữ và QR giải mã từ vé đều khớp mã `ACTIVE`. | Đạt |
| SA08 | [`718ac5e`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/718ac5e) | Hai khách cùng truy cập một đơn | Chủ đơn xem được QR. Khách khác nhận HTTP 404, không thấy tên chủ đơn, mã booking, mã truy cập hay QR của chủ đơn. | Đạt |
| SA09 | [`550a72c`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/550a72c) | So sánh trước và sau checkout | QR giải mã đúng khi `IN_USE`. Sau checkout, đơn `COMPLETED`, mã `REVOKED`. Trang chi tiết tải lại không còn QR và mã cũ. | Đạt |
| SA10 | [`96637b6`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/96637b6) | Đặt hai khung giờ riêng cho cùng một khách | Mỗi đơn có một mã `ACTIVE` riêng. QR của từng vé giải mã đúng, phần mã chữ không lẫn mã của đơn kia. | Đạt |

**Đối chiếu [F15](../../REQUIREMENTS.md#L63)** · Đạt tiêu chí QR chứa đúng mã của đơn trong các ca đã thử. `decodeTicketSvg()` dựng lại ma trận từ SVG trong HTML, đọc mặt nạ và giải mã dữ liệu trước khi so sánh với `access_codes.code`. Hàm chỉ hỗ trợ định dạng vé hiện tại (QR phiên bản 2, mức M, chế độ byte). Chưa kiểm chứng bằng camera.

### Kiểm tra bổ sung ngoài bộ test tự động

| Commit | Phạm vi | Cách kiểm tra và kết quả của Codex |
|---|---|---|
| [`59c6534`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/59c6534) | Vé và sao chép | Rà soát tiêu đề, nhãn mã chữ, ngày giờ và hướng dẫn. Mô phỏng Clipboard API xác nhận chỉ sao chép 8 ký tự, thông báo thành công đặt hẹn giờ 2 giây và có hướng dẫn thủ công khi API thiếu hoặc bị từ chối. |
| [`a377cf2`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/a377cf2) | Bố cục vé · NFR01 | Đo vé mẫu bằng Edge. Điện thoại 390 px dùng một cột, máy tính bảng 820 px và desktop 1280 px dùng hai cột 65/35. QR vuông, nút 48 × 48 px, không tràn ngang trên mẫu. |
| [`acc3b56`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/acc3b56) | Thời gian | Mô phỏng JavaScript với giờ HubPass từ `/healthz` và SQLite tạm. Badge chuyển đúng trước, trong và sau khung giờ, gồm cả hai giây biên và khi tua ngược. Đo badge trên vé mẫu ở ba chiều rộng trên, không tràn ngang. |
| [`acc3b56`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/acc3b56) | Mạng và thu hồi | Mô phỏng offline, lỗi request và timeout cho trạng thái trung tính. Khi online, vé được xác minh lại. Khi dữ liệu vé không còn mã hoặc đổi ID, giao diện gỡ QR, mã chữ và nút sao chép cũ. |

Khi tab hiển thị, giao diện kiểm tra lại HTML vé và giờ máy chủ theo chu kỳ 10 giây hoặc sớm hơn ở mốc biên. Việc phát hiện thu hồi có độ trễ. Backend quyết định quyền truy cập. Các phép đo trên vé mẫu và mô phỏng trên chưa xác nhận sinh viên đã tự kiểm tra trên thiết bị thật.

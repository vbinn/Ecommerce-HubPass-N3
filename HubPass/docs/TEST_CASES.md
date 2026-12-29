# Danh sách test tự động

Chạy: `npm test` trong thư mục `backend-node`. Test nằm trong `backend-node/test/`: `hubpass`, `authorization`, `notifications`, `agree`, `room-image`.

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

### Hồi quy tám mặt nạ QR

Ngày 28/12/2026 · [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · [`7ef6e85`](https://github.com/vbinn/Ecommerce-HubPass-N3/commit/7ef6e85). Khi chạy F18, SA05 có lúc đọc chế độ byte thành `0101` thay vì `0100` với `HUBPASS:TEST2269`. Trong `decodeTicketSvg()`, công thức cũ tính thừa phần dư của tích hàng và cột khi chia 2. Đã sửa mặt nạ 7 thành `((r + c) % 2 + product % 3) % 2 === 0`. Bộ tạo QR nghiệp vụ giữ nguyên.

Test riêng ngoài SA01–SA37 đọc số mặt nạ từ các bit định dạng SVG rồi so nội dung giải mã với chuỗi gốc. Với tiền tố `HUBPASS:`, các mẫu theo thứ tự mặt nạ 0–7 là `TEST2488`, `TEST2223`, `TEST2235`, `TEST2254`, `TEST2244`, `TEST2233`, `TEST2222`, `TEST2269`. Đã xác nhận đủ 8/8 mặt nạ. Ba lần chạy liên tiếp sau sửa đều đạt 58/58. Test này tiếp tục đạt khi chạy lại 62/62 tại `e97dc34`.

## F16

**Check-in · [Issue #9](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/9) · Cao Thị Kim Mẫn · Chờ review**

Ngày 27/12/2026, Codex chạy trên `feature/smart-access` tại `ca1281c` cùng SA22 chưa commit. Từ `backend-node/`, lệnh `node --disable-warning=ExperimentalWarning --test test/access.test.js` đạt 22/22, gồm 12/12 F16. `npm test` đạt 46/46, gồm mua combo, nhận nước và check-in/out. Dùng SQLite tạm của `test/helper.js` và đồng hồ mô phỏng.

| Test | Commit | Tình huống | Kết quả thực tế |
|---|---|---|---|
| SA11 | `f5c1d0c` | Mã ACTIVE, đã thanh toán, đúng giờ bắt đầu | Đạt. CONFIRMED chuyển IN_USE, checkin_at đúng giờ, CHECKIN OK đúng đơn. |
| SA12 | `f5c1d0c` | Mã không tồn tại | Đạt. DENIED, không gắn nhầm mã hoặc đơn, mã thật giữ nguyên. |
| SA13 | `9da1e84` | Sớm 10 phút 1 giây | Đạt sau sửa. CONFIRMED, checkin_at NULL. |
| SA14 | `9da1e84` | Sớm đúng 10 phút | Đạt. IN_USE và ghi đúng giây. |
| SA15 | `9da1e84` | Thiếu 1 đồng, sau đó giả lập CONFIRMED có mã nhưng vẫn UNDERPAID | Đạt. Luồng thật không cấp mã. Luồng giả lập từ chối vì thiếu tiền. |
| SA16 | `80a7324` | Quét lại tại quầy sau một phút | Đạt. OK rồi DENIED, giữ giờ vào ban đầu. |
| SA17 | `2c0521c` | Thu hồi mã rồi quét đúng giờ | Đạt. REVOKED bị từ chối, đơn vẫn CONFIRMED. |
| SA18 | `0368459` | Gọi trực tiếp checkIn sau valid_until 1 giây để tách NO_SHOW | Đạt. DENIED vì hết hạn, checkin_at NULL. |
| SA19 | `9a87edd` | Phòng MAINTENANCE | Đạt. Từ chối vì bảo trì, mã vẫn ACTIVE. |
| SA20 | `2d058d9` | Năm lượt quá sớm rồi quét trong giờ | Đạt theo cơ chế hiện tại. Lượt 6 và 7 bị khóa. Lượt 8 thành công khi còn bốn lượt DENIED trong 10 phút. |
| SA21 | `ca1281c` | Quét trước valid_from một giây rồi đúng giờ bắt đầu | Đạt. Hai log DENIED rồi OK đúng đơn, mã, nhân viên, lý do và thời gian. checkin_at khớp lượt OK. |
| SA22 | Chưa commit khi chạy | Hai booking có valid_from cũ sớm 15 phút, lần lượt vào qua POST /staff/checkin và POST /api/iot/open | Đạt. Cả hai từ chối lúc sớm 10 phút 1 giây, cho vào đúng 10 phút. Mở lại đúng phòng sau một phút ghi DOOR_OPEN, không thêm CHECKIN hoặc đổi giờ vào. Mốc lưu cũ giữ nguyên. |

### Đối chiếu nghiệm thu

- Trước sửa, SA13 cho vào sớm 10 phút 1 giây, SA14 đạt (37/38 toàn bộ khi có SA14). Sau sửa cả hai đạt. Theo REQUIREMENTS.md F16 và #9, `services/access.js` lấy giá trị nhỏ hơn giữa cấu hình và 10 phút cho booking. Khi đọc mã cũ, lấy mốc muộn hơn giữa giới hạn này và valid_from. Không đổi ân hạn đến trễ, thời gian sau kết thúc hay cấu hình combo. BUSINESS_RULES.md §5.1 còn ghi 15 phút trước giờ vào.
- Đạt các trường hợp đã thử của F16, #9 và §5.2 về mã, thời gian, thanh toán, trạng thái và bảo trì. Chưa phát hiện hồi quy trong bộ test. API IoT mô phỏng hỗ trợ khách tự vào. Chưa kiểm tra phần cứng, chưa thấy nút tự check-in riêng trên web khách hàng.
- §5.1 còn thiếu. Bộ đếm cộng mọi DENIED cùng mã trong 10 phút, kể cả lý do nghiệp vụ và lượt đang khóa, nên có thể kéo dài khóa. Chưa xác định chuỗi sai liên tiếp. Lễ tân thấy lỗi khi quét và có nhật ký, chưa thấy cảnh báo chủ động khi đạt ngưỡng. Chờ nhóm thống nhất.

## F17

**Check-out · [Issue #11](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/11) · Cao Thị Kim Mẫn · Chờ review**

Ngày 28/12/2026, Codex chạy lại `npm test` trong `backend-node/` tại `082bd03`. Toàn bộ 52/52 đạt, gồm 6/6 test F17 trong `test/access.test.js` trên SQLite tạm.

| Test | Commit | Tình huống | Kết quả thực tế |
|---|---|---|---|
| SA23 | `6e66e1e` | Trả phòng đúng giờ | Đạt. IN_USE chuyển COMPLETED, checkout_at và một log CHECKOUT OK cùng thời điểm end_at. |
| SA24 | `6e66e1e` | Dùng lại mã sau check-out | Đạt. Mã chuyển REVOKED, revoked_at bằng giờ trả phòng, lý do “Đã check-out”. Không còn mã ACTIVE, quét lại bị từ chối, đơn vẫn COMPLETED. |
| SA25 | `6e66e1e` | Thử trả phòng lần hai sau một giờ | Đạt. Từ chối, giữ giờ trả phòng, số dư điểm, tổng chi tiêu, một giao dịch EARN và một log thành công. Không tạo khoản thu phụ phí. |
| SA26 | `082bd03` | Đơn PAID chưa check-in | Đạt. Từ chối, giữ CONFIRMED và mã ACTIVE, checkout_at vẫn NULL. Không cộng điểm hoặc tính phụ phí. |
| SA27 | `082bd03` | Hai phiên lễ tân gửi POST tới `/staff/booking/:code/checkout` gần đồng thời | Đạt. Hai phản hồi 302, hai trang đích 200. Một thông báo thành công, một từ chối. Một log CHECKOUT OK, một giao dịch EARN, số dư tăng đúng một lần, không phát sinh phụ phí. |
| SA28 | `082bd03` | Hai đơn trả đúng giờ và muộn đúng 10 phút theo đồng hồ mô phỏng | Đạt. Cả hai hoàn tất đúng thời điểm mô phỏng, phí bằng 0, không tạo thanh toán SURCHARGE. |

**Nghiệm thu.** SA23 và SA24 xác nhận hai tiêu chí chính của REQUIREMENTS.md F17 về hoàn tất đơn và vô hiệu hóa mã. Bộ test kiểm tra service và luồng lễ tân, chưa xác minh khách tự quét QR để trả phòng.

**Giới hạn SA27.** Hai phiên có CSRF riêng gửi yêu cầu bằng `Promise.all()` tới cùng một tiến trình Node.js. Các thao tác SQLite có thể chạy tuần tự. Kết quả chưa chứng minh khả năng chống xử lý trùng giữa nhiều tiến trình hoặc khi có khoản phụ phí thực tế.

**Phụ phí.** BUSINESS_RULES.md miễn phí 10 phút đầu. Công thức sau mốc này còn chờ nhóm thống nhất về đơn giá và cách đếm block 15 phút. SA28 chỉ kiểm tra hai mốc miễn phí. SA25 thử lại trên đơn đã hoàn tất nên không kiểm chứng cách tính phí quá giờ.

## F18

**Theo dõi thời gian · [Issue #13](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/13) · Cao Thị Kim Mẫn · Chờ review**

Ngày 28/12/2026, Codex chạy lại `npm test` từ `backend-node/` trên nhánh `feature/smart-access` tại `e97dc34`. Kết quả 62/62 đạt, gồm 9/9 ca F18 trong `test/access.test.js`. Các ca dùng đồng hồ HubPass và SQLite tạm. SA37 kiểm tra trực tiếp mẫu hiển thị với dữ liệu giả lập.

| Test | Commit | Kết quả đã kiểm chứng |
|---|---|---|
| SA29 | `259fc9d` | Đạt. Đặt 10:00–12:00, thực tế vào 10:03:17 và ra 11:52:37 theo giờ địa phương. Cả checkin_at và checkout_at khớp log thành công đến giây. Giờ ra sau giờ vào. |
| SA30 | `259fc9d` | Đạt. Theo ID tăng dần có đúng ba sự kiện CHECKIN DENIED, CHECKIN OK và CHECKOUT OK, đúng thời điểm và ID lễ tân, không trùng. |
| SA31 | `259fc9d` | Đạt. Chủ đơn xem /me/bookings/:code nhận HTTP 200. HTML khớp thời gian đến phút, hành động và kết quả của ba sự kiện, mới nhất trước. |
| SA32 | `259fc9d` | Đạt. Khách thứ hai đã đăng nhập nhận 404 khi xem đơn của khách thứ nhất. Nội dung không lộ mã đơn, tên khách, lịch sử hoặc các mốc giờ. |
| SA33 | `259fc9d` | Đạt. Lễ tân và Admin xem /staff/booking/:code nhận 200 với đúng giờ vào, ra và nhật ký. Chủ đơn và nhân viên F&B nhận 403, không thấy nhật ký quầy. |
| SA34 | `e97dc34` | Đạt. Cả hai trang hiển thị 1 giờ 49 phút từ 1 giờ 49 phút 20 giây thực tế, bỏ giây lẻ. Có biểu tượng vào, ra và từ chối. |
| SA35 | `e97dc34` | Đạt. Đơn IN_USE vào sau giờ đặt 4 phút. Tải lại sau 5 và 65 phút tính từ giờ vào lần lượt hiện “0 giờ 05 phút” và “1 giờ 05 phút”, ghi rõ tính đến lúc tải trang. |
| SA36 | `e97dc34` | Đạt. Đơn đã trả tiền nhưng chưa check-in không có phần tổng thời lượng trên cả hai trang. |
| SA37 | `e97dc34` | Đạt. Thiếu mốc, sai định dạng, ngày không tồn tại hoặc giờ ra trước giờ vào đều hiện “Chưa đủ dữ liệu”, không hiện NaN. |

### Kiểm tra giao diện và nghiệm thu

Giao diện `dcb57cc` dùng chung `hubpass/templates/booking_history.html` cho khách và quầy. Timeline phân biệt check-in, check-out và từ chối bằng biểu tượng, màu và chữ, giữ lý do và thứ tự mới nhất trước. Đơn COMPLETED tính từ hai mốc thực tế. Đơn IN_USE tính khi tải trang theo giờ máy chủ, không tự đếm liên tục.

Trong phiên triển khai, Codex đo bằng Edge headless với hồ sơ và dữ liệu tạm. Mỗi độ rộng được thử trên cả hai trang ở hai trạng thái, tổng cộng 12 trường hợp. Đây là phép đo trên trình duyệt mô phỏng độ rộng, chưa xác nhận thử trên điện thoại thật.

| Độ rộng | Trang khách | Trang lễ tân | Kết quả tại vùng lịch sử |
|---|---|---|---|
| 390 px | Không tràn ngang | Không tràn ngang | 0 px tràn |
| 820 px | Không tràn ngang | Không tràn ngang | 0 px tràn |
| 1280 px | Không tràn ngang | Không tràn ngang | 0 px tràn |

**Kết luận.** Đủ bằng chứng cho tiêu chí F18 trong REQUIREMENTS.md về nhật ký có đủ giờ vào, ra và cho yêu cầu của Issue #13 về thời gian chính xác, quyền xem dữ liệu. Chờ Bình review. Chưa ghi nhận phê duyệt.

# CHANGES – 30/12/2026: Thời lượng tìm phòng và nhãn ngày trên bảng giờ

- **Tìm phòng (`/rooms`):** bộ lọc "Thời lượng" có thêm 5 giờ và 7 giờ, khách chọn được đủ từ 1 đến 8 giờ. Trước đây chỉ có 1, 2, 3, 4, 6 và 8 giờ.
- **Bảng giờ trang chủ:** khi bảng không hiện lịch hôm nay, tiêu đề ghi ngày cụ thể, ví dụ "Bảng giờ ngày 31/12/2026", thay cho "Bảng giờ ngày mai". Nhãn vẫn đúng khi ngày đặt được gần nhất không phải ngày mai, chẳng hạn do cơ sở đóng cửa.
- Chỉ sửa giao diện ở `templates/public/rooms.html` và `templates/public/home.html`. Không đổi cách tính giá, quy tắc đặt phòng, API hay CSDL.
- **Còn lại:** ô "Thời lượng" ở trang chi tiết phòng (`templates/public/room_detail.html`) chưa có 5 và 7 giờ. Khách tìm theo 5 hoặc 7 giờ rồi mở phòng thì ô này quay về 1 giờ.
- Kiểm thử: 154/154 test đạt (`npm test`). Chưa có test riêng cho hai thay đổi này.

---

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

# CHANGES – 25–27/12/2026: combo, chọn ghế, thực đơn, trang quản trị

## Tóm lược
| Phần | Thay đổi |
|---|---|
| Combo | Combo theo giờ kèm nước; admin thêm, sửa, ẩn, bán lại combo |
| Chọn ghế | Sơ đồ khu học chung 100 chỗ, xem 2D hoặc 3D, chọn đúng ghế mong muốn |
| Thực đơn | Bảng menu nền đen, tên món màu vàng |
| Dashboard | Giao diện mới, thêm số liệu phòng, booking, khách, combo |
| Sidebar admin | 30 chức năng có icon, chỉ hiện trong trang quản trị |

## Combo ngồi lâu kèm nước
- Thêm 3 combo vào dữ liệu mẫu: Khởi Động 3 Giờ (49.000đ), Nửa Ngày 5 Giờ (59.000đ), Cả Ngày 2 Ly (79.000đ). Hai combo cũ giữ nguyên giá.
- Mỗi combo có thêm số giờ ngồi, số ly nước và giá mua lẻ (Admin chỉnh được). Trang combo hiện giá gạch ngang và số tiền tiết kiệm.
- Lễ tân phát nước từng ly đến khi đủ; combo theo giờ hết giờ thì hiện nhãn "Quá giờ".
- Không bán combo theo giờ khi hôm đó không còn đủ giờ. Đơn đã mua giữ số giờ và số ly lúc mua.

## Quản lý combo trong tài khoản admin
- Vào từ sidebar "Quản lý combo" hoặc ô "Combo bán chạy" trên Dashboard. Danh sách có nhãn "Đang bán" / "Đã ẩn", combo đang bán xếp trước.
- Thêm, sửa, ẩn và bán lại combo (`POST /admin/combos/<id>/restore`). Ẩn combo không ảnh hưởng đơn đã đặt.
- Không cho lưu khi trùng tên, giá dưới 1.000đ, giá mua lẻ thấp hơn giá combo hoặc chưa nhập đồ uống.
- Sửa giá, số giờ, số ly không ảnh hưởng đơn đã bán; sửa tên, mô tả, đồ uống thì vé đã bán cũng đổi theo.

## Chọn ghế khu học chung (100 chỗ)
- Sơ đồ mặt bằng: 20 ghế bar cạnh cửa kính (W1–W20), 4 bàn dài 10 chỗ (L1–L4), 10 bàn cafe 4 chỗ (T1–T10). Trên điện thoại cuộn ngang.
- Dùng chung cho đặt theo giờ, mua combo và bán tại quầy. Đặt theo giờ chọn được nhiều ghế; combo chọn một ghế, giữ cả ngày.
- **Gộp chung 100 chỗ:** bỏ khu "Combo / Vãng lai" và hạn mức 60 ghế theo giờ / 40 combo (hai mục này không còn trong Cấu hình). Ghế nào cũng chọn được cho mọi loại đơn. Bố cục và màu sơ đồ giữ nguyên, nhãn đổi thành "Bàn cafe 4 chỗ".
- Combo chỉ bán khi còn ghế trống suốt từ lúc mua (hoặc giờ mở cửa) tới lúc đóng cửa.
- Máy chủ chặn hai đơn giữ cùng ghế trong giờ trùng nhau, kể cả đơn đang chờ thanh toán. Đơn hủy hoặc hết hạn thì nhả ghế.
- Không chọn ghế thì hệ thống tự xếp: bàn dài, bàn bar, rồi bàn cafe. Gia hạn phải ngồi tiếp ghế cũ; đổi lịch giữ ghế cũ nếu còn trống, nếu không thì xếp ghế khác và báo khách.
- Số ghế hiện ở trang thanh toán, chi tiết đơn, thông báo và màn hình lễ tân.
- Trang Sơ đồ: bấm vào phòng để mở trang đặt. Khu học chung chỉ báo kín khi hết chỗ (trước đây có một người đặt đã báo "Đang có người").
- Trang phòng có nút chuyển **2D / 3D** (mặc định 2D). Chế độ 3D dựng khối bằng CSS, xoay trái/phải được và có nút đặt lại góc nhìn; cách chọn ghế và tính giá không đổi.
- API mới: `GET /api/rooms/<id>/seats`. Mã chính: `backend-node/src/services/seats.js`, `hubpass/static/js/seats.js`.

## Trang thực đơn `/menu`
- Bố cục bảng menu: Đồ uống, Đồ ăn và Ăn vặt, dải MENU dọc. Tablet chuyển dải MENU lên trên; điện thoại xếp một cột.
- Nền đen, tên món màu vàng thương hiệu, giá màu trắng. Món hết hàng có nhãn "Hết hàng"; món có mô tả thì hiện bên dưới tên.

## Dashboard quản trị `/admin`
- Chia thành các phần: Cần xử lý, Doanh thu, Phòng, Booking, Khách, Combo & món; có thanh nhảy nhanh. Mọi số liệu và liên kết cũ vẫn còn, cách tính không đổi.
- Số liệu mới: tình trạng phòng lúc này theo loại; đơn theo trạng thái, kênh, tỷ lệ hủy và vắng mặt; khách theo hạng, khách quay lại, khách chi nhiều nhất; suất combo 7 ngày tới, ly nước chưa phát.
- Biểu đồ có trục số, rê chuột xem giá trị, mục "Xem bảng số liệu" bên dưới.
- Các hàm mới trong `backend-node/src/services/reports.js` chỉ dùng `SELECT`. Không sửa tính tiền, trạng thái đơn, phân quyền hay schema.
- Mã chính: `services/reports.js`, `charts.js` (`columnFigure`), `routes/admin.js`, `templates/admin/dashboard.html`.

## Sidebar chức năng của admin
- Thay cho thanh công cụ ngang và khối "Quản lý" cuối Dashboard. 30 chức năng có icon, chia 6 nhóm: Tổng quan, Vận hành, Đơn & khách, Phòng & sản phẩm, Tài chính, Hệ thống.
- Đánh dấu trang đang mở; nhóm thu gọn được và trình duyệt nhớ lựa chọn. Màn hình từ 1000px trở xuống mở bằng nút "Chức năng quản trị".
- Chỉ hiện ở các trang `/admin` và `/staff`. Ở trang dành cho khách, admin không thấy thanh chức năng; bấm nút "HubPass" trên đầu trang để vào.
- Lễ tân và F&B vẫn dùng thanh ngang. Phân quyền không đổi.
- Mã chính: `templates/admin/_sidebar.html`, `templates/base.html`, `static/js/app.js`.

## Cơ sở dữ liệu
Các cột mới tự được thêm khi khởi động, dữ liệu cũ giữ nguyên:

| Bảng | Cột mới |
|---|---|
| `combos` | `hours`, `drink_qty`, `list_price` |
| `combo_orders` | `hours`, `drink_qty`, `drinks_claimed`, `seat_codes` |
| `bookings` | `seat_codes` |

- CSDL đã có dữ liệu **không** tự có 3 combo mới: thêm trong Admin → Combo, hoặc chạy `npm run reset-db` (xóa hết dữ liệu).
- Đơn chưa có ghế hoặc mang mã ghế của sơ đồ đầu tiên (A1–J10) vẫn được chừa đủ chỗ, nhưng lễ tân phải chỉ ghế khi khách đến.

## Kiểm tra
Thêm 12 test, tổng 35 test đều đạt. Đã xem trên trình duyệt: chọn ghế ở 1280 và 390px; thực đơn ở 1280, 1024, 820 và 390px; Dashboard ở 1280, 820 và 390px; 29 trang trong sidebar ở 1280, 1024 và 390px. `docs/TEST_RESULTS.txt` vẫn là kết quả của lần chạy 23 test.

## Cần nhóm chốt
- Giá 3 combo mới.
- Khách ngồi quá giờ combo có bị tính phụ phí không (hiện chỉ báo cho lễ tân).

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

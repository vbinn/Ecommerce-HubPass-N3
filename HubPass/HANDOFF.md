# HANDOFF – HubPass (cập nhật 27/12/2026)

Đọc file này trước khi làm tiếp. Nhật ký cho nhóm: `CHANGES.md`. Quy tắc nghiệp vụ: `BUSINESS_RULES.md`.

## 1. Bối cảnh
- Website đặt phòng học, combo, đồ ăn nước. Node.js (Express, `node:sqlite`, Nunjucks), JS và CSS thuần. Mã máy chủ ở `backend-node/`, giao diện ở `hubpass/`.
- Chủ dự án trao đổi bằng tiếng Việt, phụ trách phần Combo, F&B và dashboard. Nhánh đang làm: `feature/combo-admin`.
- Chạy: `npm start` trong `backend-node` (cổng mặc định 5000). Test: `npm test`, hiện có 35 test, lần chạy gần nhất đều đạt.
- Phần code bên dưới đã được chủ dự án commit (mới nhất `d686143`).

## 2. Đã làm (giữ nguyên, không làm lại)

### Combo
| Combo | Giờ | Nước | Giá | Mua lẻ |
|---|---|---|---|---|
| Khởi Động 3 Giờ (mới) | 3 | 1 ly | 49.000đ | 74.000đ |
| Nửa Ngày 5 Giờ (mới) | 5 | 1 ly | 59.000đ | 104.000đ |
| Ngày Tập Trung | cả ngày | 1 ly | 69.000đ | 149.000đ |
| Cả Ngày 2 Ly (mới) | cả ngày | 2 ly | 79.000đ | 178.000đ |
| Ngày Thoải Mái | cả ngày | 1 ly + bánh | 99.000đ | 174.000đ |

- Mua lẻ = ghế 15.000đ/giờ (combo cả ngày tính 8 giờ) + nước 29.000đ/ly + bánh 25.000đ.
- Đơn chốt số giờ và số ly lúc mua. Phát nước từng ly. Quá giờ chỉ hiện nhãn cho lễ tân, không thu thêm tiền.
- Không bán combo theo giờ nếu hôm nay không còn đủ giờ trước khi đóng cửa.

### Quản lý combo của admin
- `/admin/combos`: thêm, sửa, ẩn, bán lại. Dùng khung danh mục chung (`routes/catalog.js`, `admin/list.html`, `admin/form.html`), sửa hai mẫu này là ảnh hưởng mọi danh mục.
- Không có xóa combo, vì đơn cũ còn tham chiếu.

### Chọn ghế khu học chung (100 chỗ)
- Mặt bằng: W1–W20 (bar cạnh cửa kính), L1–L4 (bàn dài 10 ghế, mã `L2-4`), T1–T10 (bàn cafe 4 ghế, mã `T8-2`).
- Một quỹ chung 100 ghế cho đặt theo giờ và combo, không còn hạn mức 60/40 (chủ dự án yêu cầu gộp). Số ghế còn: `seats.freeCount` (trống suốt khung giờ), `availability.hallSeatsLeft` (trừ combo đang giữ). Bàn T giữ màu vàng nhưng chỉ là "Bàn cafe", đừng gắn lại nhãn khu combo.
- Đặt theo giờ: chọn nhiều ghế, giữ trong khung giờ. Combo: một ghế, giữ cả ngày.
- `services/seats.js` kiểm tra ghế trong giao dịch tạo đơn, tính cả đơn đang chờ thanh toán. Gia hạn phải ngồi tiếp ghế cũ; đổi lịch giữ ghế cũ nếu được, nếu không thì xếp ghế khác và báo khách.
- Tự xếp ghế khi khách không chọn: L, rồi W, rồi T, giống nhau cho mọi loại đơn.
- Một sơ đồ dùng ở 4 nơi: trang phòng, trang combo, khách vãng lai, bán combo tại quầy. Sửa macro `seatmap` hoặc `static/js/seats.js` là ảnh hưởng cả 4.
- Xem 3D (chỉ ở trang phòng): macro `seat_view()` đặt cạnh tiêu đề, `show()`/`place()` trong `static/js/seats.js`, CSS `.is-3d`. JS tự tính độ thu nhỏ để sơ đồ không bị cắt khi xoay (±56°). Muốn có ở trang khác thì thêm `seat_view()` vào cùng `.panel` với `seatmap()`.
- Trang `/floor`: bấm vào phòng để mở trang đặt.

### Thực đơn `/menu`
- 3 cột: Đồ uống | Đồ ăn, Ăn vặt | dải MENU dọc. Từ 640 đến 1023px dải MENU nằm ngang phía trên, dưới 640px xếp một cột.
- Bảng nền đen (`--ink`), tên món vàng (`--hl`), giá, tiêu đề nhóm và chữ MENU trắng, mô tả và món hết hàng xám. Nền trang vẫn sáng.
- Mô tả món nhập trong Admin → Thực đơn đồ ăn & nước (ô "Mô tả" có sẵn).

### Dashboard admin `/admin`
- Yêu cầu của chủ dự án: giữ 100% logic cũ, chỉ chỉnh giao diện và thêm truy vấn đọc. `kpis()` và các hàm báo cáo cũ giữ nguyên; hàm mới là `roomSummary`, `bookingSummary`, `customerSummary`, `comboSummary` trong `reports.js`.
- Dashboard vẽ bằng `columnFigure` (`charts.js`); `barChart` vẫn dùng cho `/admin/reports`.
- Phần Booking tính theo **ngày sử dụng** để khớp bộ lọc của `/admin/bookings`; ô "Đơn phòng 30 ngày" (số cũ) tính theo **ngày đặt**, nên hai số có thể khác nhau.
- Sidebar admin: `templates/admin/_sidebar.html` (danh sách `GROUPS`, icon SVG `ICONS`), bật trong `base.html` qua biến `shell`. Admin không còn thanh ngang ở trang khách (chủ dự án yêu cầu ẩn), chỉ có nút "HubPass". Thêm trang admin mới thì thêm vào `GROUPS` và sửa số 30 trong test. Kiểu gọn dùng `body:has(.role-bar, .side)`.
- Lớp CSS `.split` đã có sẵn trong `app.css`; tìm tên lớp trước khi đặt lớp mới.

### Cơ sở dữ liệu
- Cột mới: `combos` (`hours`, `drink_qty`, `list_price`), `combo_orders` (`hours`, `drink_qty`, `drinks_claimed`, `seat_codes`), `bookings` (`seat_codes`).
- `migrate()` trong `src/db.js` tự thêm cột cho CSDL cũ. Thêm cột mới thì sửa cả `hubpass/schema.sql` và `migrate()`.

## 3. Lỗi đã gặp, đừng lặp lại
| Đã sai / dễ sai | Cách làm đúng |
|---|---|
| Mô tả yêu cầu ghi mã màu, font của bản thiết kế cũ (`#15202b`, `#ffd84a`, `#eff2f1`, Be Vietnam Pro) | `app.css` hiện dùng `--ink #0e0c0c`, `--hl #ffde21`, `--canvas #fbfcf8`, font Libre Franklin + Imbue. Dùng biến CSS, báo lại chỗ lệch. Riêng sơ đồ ghế dùng `#15202b` và `#ffd84a` theo yêu cầu |
| Sơ đồ ghế đầu tiên là lưới A–J tự giả định, phải làm lại | Không quay lại lưới A–J. Bố cục chưa rõ thì hỏi trước |
| Đổi mã ghế khi đã có đơn thật | Đơn mang mã cũ (A1–J10) hoặc chưa có ghế phải được chừa chỗ (`loose` trong `seats.js`), không được báo lỗi |
| Thuộc tính `hidden` không ẩn được `.field` vì CSS đặt `display` | Đã có `.field[hidden]`. Dùng `hidden` với phần tử khác thì xem lại trên trình duyệt |
| `badge()` in thẳng mã trạng thái khi thiếu nhãn (từng thiếu `SOLD_OUT`) | Thêm nhãn vào `LABELS` trong `macros.html` |
| Tên món dài bị nhãn "Hết hàng" ép hẹp; hình trang trí nằm sau chữ trên điện thoại | Thử với tên dài, món hết hàng, món có mô tả, ở 390px |
| Đặt `overflow`, `opacity`, `filter` lên phần tử bên trong `.plan` làm phẳng khối 3D | Giữ các thuộc tính này ở ngoài `.plan`. Góc nghiêng trong CSS (52°, 1100px) phải khớp `TILT`, `DEPTH` trong `seats.js` |
| Test dùng hàm chưa import (`day`) | Kiểm tra dòng import từ `./helper` |
| Nói "chưa kiểm tra" điều có thể xem ngay (ô mô tả món trong Admin) | Mở file kiểm tra rồi mới báo |

Lưu ý kỹ thuật:
- CSP chỉ cho script từ `'self'`: không viết JS inline.
- Đường dẫn dự án có khoảng trắng và dấu tiếng Việt: luôn đặt trong dấu nháy.
- `instance/hubpass.db` là dữ liệu thật của chủ dự án. Thử nghiệm trên CSDL tạm; `npm run reset-db` xóa hết dữ liệu, chỉ chạy khi được yêu cầu.
- Có thể chia test theo nhóm bằng `--test-name-pattern` và chạy song song cho nhanh, nhưng vẫn phải chạy đủ mọi nhóm.
- Thay đổi giao diện cần xem trên trình duyệt thật, không chỉ dựa vào test. Trang cuộn mượt nên chụp ảnh ngay sau khi cuộn sẽ sai vị trí.

## 4. Còn lại
Chủ dự án hoặc nhóm cần chốt, chưa tự ý làm:
1. Giá 3 combo mới (hiện là giá đề xuất).
2. Khách ngồi quá giờ combo có bị tính phụ phí không.

Cần lưu ý:
- CSDL cũ không tự có 3 combo mới, và 2 combo cũ chưa có giá mua lẻ: nhập trong Admin → Combo.
- Khách giữ vé mã ghế cũ cần lễ tân chỉ ghế khi đến.
- `docs/TEST_RESULTS.txt` còn là kết quả của lần chạy 23 test.

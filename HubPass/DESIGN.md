# DESIGN – Design System HubPass

> Nguồn thật là `hubpass/static/css/app.css` (biến CSS ở đầu file). Giá trị dưới đây là **bản đề xuất đã được cài đặt**; Duyên (phụ trách thiết kế) cần xem lại, chỉnh trong Figma và cập nhật cả hai nơi cho khớp.

Link Figma: https://www.figma.com/design/CDpQsmf92HgqDr0iprSnSW (Duyên duyệt lại)

## Ý tưởng thiết kế
“**Bảng giờ & vé**”: trang chủ mở đầu bằng bảng giờ tối màu giống bảng chuyến tàu (ô vàng = còn chỗ); vé đặt phòng có đường cắt đứt và mã QR như vé lên tàu. Phần còn lại tĩnh, nhiều khoảng trắng, nhấn xanh cho hành động và vàng cho “còn trống/nổi bật”.

## Màu sắc (biến CSS)
| Vai trò | Biến | Giá trị |
|---|---|---|
| Chữ, bảng giờ, thanh nhân viên | `--ink` | `#15202b` |
| Nền trang | `--canvas` | `#eff2f1` |
| Bề mặt thẻ | `--surface` | `#ffffff` |
| Hành động chính | `--blue` / `--blue-d` | `#2347e6` / `#1a35b8` |
| Nổi bật, chỗ trống | `--hl` / `--hl-d` | `#ffd84a` / `#e8bd1a` |
| Thành công | `--ok` | `#0f6e48` |
| Cảnh báo | `--warn` | `#8a5700` |
| Lỗi | `--bad` | `#b52f2f` |

## Chữ
Be Vietnam Pro (thiết kế cho tiếng Việt), trọng lượng 400/500/600/800; dự phòng font hệ thống. Tiêu đề 800, nội dung 400, nhãn 600. Cỡ nội dung 16px.

## Hình khối và khoảng cách
Bo góc nhỏ cho điều khiển (6px), vừa cho thẻ (10px), lớn cho vé (18px). Viền 1px `#d9dfde`, gần như không đổ bóng. Khoảng cách theo bội số ~0,3–0,5rem; vùng chạm tối thiểu 44px.

## Component có sẵn (trong `app.css`)
Nút (`.btn`, `-ghost`, `-hl`, `-danger`, `-ok`, `-sm`), ô nhập, thẻ (`.panel`), nhãn trạng thái (`.badge` + `b-ok|warn|bad|info|hl`), bảng (`.table`), thông báo (`.flash`), bảng giờ (`.board`, `.cell`), dòng phòng (`.room-row`), lưới khung giờ (`.slots`, `.slot`), vé (`.ticket`), thẻ thành viên (`.member-card`), thống kê (`.stat`), biểu đồ (`.chart`), sơ đồ tầng (`.floor`), thiết bị cửa (`.door`), tab, phân trang.

## Hiệu ứng có mục đích UX (yêu cầu tối thiểu 3 của GV)
1. **Chọn khung giờ:** ô giờ đổi màu vàng khi chọn, giá cập nhật ngay (phản hồi tức thì, tránh đặt nhầm).
2. **Đếm ngược giữ chỗ** nhấp nháy nhẹ và tự tải lại khi hết hạn (nhắc khách thanh toán).
3. **Trạng thái thanh toán tự cập nhật** (hỏi định kỳ) rồi tự chuyển trang khi đã nhận tiền.
4. Nút nhấn thu nhỏ khi bấm, thẻ phòng nổi nhẹ khi rê chuột (xác nhận có thể bấm).
Tất cả tắt khi người dùng bật “giảm chuyển động” (`prefers-reduced-motion`).

## Quy tắc
1. Cần component mới thì dùng lớp có sẵn; chưa có thì thêm vào `app.css` và ghi ở đây.
2. Trạng thái đơn/thanh toán luôn dùng macro `badge()` trong `templates/macros.html` để cùng màu ở mọi trang.
3. Mọi form có nhãn (`label`), thông báo lỗi rõ và trạng thái tải. Hình có `alt`, thao tác được bằng bàn phím, tương phản đạt chuẩn.
4. Responsive: kiểm tra tối thiểu 390px (điện thoại), 820px (máy tính bảng), 1280px (máy tính).

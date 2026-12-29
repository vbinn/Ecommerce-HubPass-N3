# TASKS – Danh sách việc theo từng bước

> **Lưu ý:** thư mục này đã kèm mã nguồn mẫu do AI tạo (xem `README.md`). Dấu `[ ]` nghĩa là **nhóm cần tự đọc hiểu, chạy, kiểm thử, chỉnh theo quyết định của nhóm** rồi mới tick `[x]`. Không tick chỉ vì mã đã tồn tại.

> Cho AI: làm **từng task một**, theo thứ tự. Chỉ làm task của người dùng. Xong task thì nhắc cập nhật `[ ]` → `[x]` và ghi vào `PROGRESS.md`. Không nhảy sang task sau khi task trước chưa chạy được.
>
> Lịch 4 tuần là **đề xuất**, điều chỉnh theo deadline chính thức `[CẦN CHỐT]`.

## Tuần 1 – Chốt nền tảng (cả nhóm)
- [ ] Chốt công nghệ frontend/backend/CSDL và nơi deploy
- [ ] Chốt deadline chính thức, lịch họp nhóm
- [ ] Khởi tạo repo, cấu trúc thư mục, `.gitignore`, `.env.example`
- [ ] Vẽ ERD tổng cho 6 nhóm bảng
- [ ] Chốt quy ước API và hợp đồng dữ liệu giữa các module
- [ ] Chốt Figma, màu, font, component chung (Duyên)
- [ ] Quyết định SePay thật hay thêm bản giả lập dự phòng
- [ ] Quyết định IoT: mô phỏng giao diện
- [ ] Mỗi người tạo Issue và nhánh của mình

## Tuần 2 – Lập trình module cốt lõi (P0)

### Trí – Booking & Room (`feature/booking-management`)
- [ ] F07 Quản lý phòng: thêm, sửa, ẩn; giá, sức chứa
- [ ] F08 Hiển thị lịch trống
- [ ] F09 Đặt phòng + chống trùng lịch (kể cả yêu cầu gần đồng thời)
- [ ] F10 Tính chi phí theo thời lượng
- [ ] F11 Lịch sử và trạng thái booking
- [ ] F12 Hủy đặt phòng
- [ ] Test case cho chống trùng lịch

### Mẫn – Smart Access (`feature/smart-access`)
- [ ] F14 Sinh mã ngẫu nhiên cho từng lượt đặt — [Issue #7](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/7) · [SA01–SA04](docs/TEST_CASES.md#f14) đạt 4/4 ngày 27/12/2026. Chờ Mẫn xác nhận đã tự chạy và hiểu code trước khi đánh dấu hoàn thành.
- [ ] F15 Tạo QR từ token — **Chờ review** · [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · [SA05–SA10](docs/TEST_CASES.md#f15) đạt 6/6 ngày 27/12/2026. Đã cải tiến vé đặt phòng, sao chép mã, bố cục theo màn hình và badge hiệu lực. Chờ Mẫn xác nhận tự chạy và hiểu code trước khi đánh dấu hoàn thành.
  - 28/12/2026 · `7ef6e85` sửa mặt nạ 7 trong helper giải mã. Hồi quy bổ sung xác minh đủ 8 mặt nạ, giữ nguyên SA05–SA10.
- [ ] F16 Check-in (kiểm tra mã, thời gian, thanh toán) — **Chờ review** · [Issue #9](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/9) · [SA11–SA22](docs/TEST_CASES.md#f16) đạt 12/12 ngày 27/12/2026, gồm mã cũ tại quầy và IoT. Chờ Bình review. Nhóm chưa chốt thay đổi khóa tạm và cảnh báo chủ động cho lễ tân.
- [ ] F17 Check-out — **Chờ review** · [Issue #11](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/11) · [SA23–SA28](docs/TEST_CASES.md#f17) đạt 6/6 ngày 28/12/2026. Còn chờ chốt phụ phí sau 10 phút. SA27 chưa kiểm tra nhiều tiến trình.
- [ ] F18 Theo dõi thời gian sử dụng + nhật ký ra vào — **Chờ review** · [Issue #13](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/13) · [SA29–SA37](docs/TEST_CASES.md#f18) đạt 9/9 ngày 28/12/2026. Đã kiểm tra giờ thực tế, timeline, quyền truy cập và giao diện 390/820/1280 px. Chờ Bình review.
- [ ] Quản lý mã: hết hạn, thu hồi, chống dùng trái phép

### Quỳnh – Customer UI (`feature/customer-ui-map`)
- [ ] F04 Trang chủ
- [ ] F05 Danh sách và chi tiết phòng
- [ ] F06 Tìm kiếm, lọc (ngày, giờ, loại phòng, giá)
- [ ] Responsive

### Duyên – Design System (`feature/membership-voucher`)
- [ ] F34 Figma, màu, font, component chung (xong trong tuần 1 - đầu tuần 2)
- [ ] Bảng `membership_tiers`, `vouchers` và dữ liệu mẫu

### Tùng – Auth & Payment (`feature/auth-payment`)
- [x] F01 Đăng ký, đăng nhập, đăng xuất, quản lý phiên
- [x] F03 Phân quyền CUSTOMER, RECEPTION, FNB_STAFF và ADMIN theo Business Rules
- [x] F02 Cập nhật thông tin cá nhân
- [x] Băm mật khẩu, bảo vệ API key
- [x] F13 Tích hợp VietQR động, VA và SePay Checkout Sandbox
- [x] Xác minh giao dịch qua Webhook/IPN và chống ghi nhận trùng
- [x] Tài liệu cấu hình SePay và test case F13

### Bình – Combo & Dashboard (`feature/combo-dashboard`)
- [ ] F29 Khung Admin Dashboard (tổng hợp phòng, booking, khách)
- [ ] Soạn kế hoạch test tích hợp
- [ ] Bảng `combos`, `study_areas` và dữ liệu mẫu

## Tuần 3 – Mở rộng và tích hợp
- [ ] **Mốc MVP:** chạy trọn luồng F01–F18 (đăng nhập → đặt → thanh toán → QR → check-in/out)
- [ ] Quỳnh: F19 bản đồ, F20 sơ đồ đến phòng
- [ ] Duyên: F21 thẻ thành viên, F22 tích điểm, F23 xếp hạng, F24 voucher (kết nối với thanh toán của Tùng)
- [ ] Bình: F25 quản lý combo, F26 mua combo, F27 sức chứa, F28 quản lý sử dụng combo
- [ ] Trí: F31 gia hạn đặt phòng
- [x] Tùng: F32 thông báo và nhắc lịch trên web
- [ ] Bình: F30 thống kê doanh thu và công suất
- [ ] Mẫn: F33 IoT (mô phỏng giao diện) nếu còn thời gian

## Tuần 4 – Kiểm thử và hoàn thiện
- [ ] Bình: test tích hợp toàn bộ luồng
- [ ] Mỗi người: sửa lỗi module mình, hoàn thiện test case
- [ ] Hoàn thiện `README.md`, `AI_USAGE.md`, báo cáo
- [ ] Dữ liệu demo, kịch bản demo, tập dượt
- [ ] Deploy bản demo

## Thứ tự cắt khi trễ tiến độ *(đề xuất)*
F33 → F20 → F30 → F23 → các P1 còn lại. **Không cắt P0.**

## Checklist nghiệm thu

**Trí:** [ ] Quản lý phòng [ ] Kiểm tra lịch trống [ ] Đặt phòng không trùng lịch [ ] Tính tiền, hủy, gia hạn
**Mẫn:** [ ] Sinh mã và QR [ ] Check-in hợp lệ [ ] Check-out hợp lệ [ ] Nhật ký truy cập [ ] API hoặc mô phỏng IoT
**Quỳnh:** [ ] Trang chủ, danh sách phòng [ ] Chi tiết, tìm kiếm, lọc [ ] Bản đồ cơ sở [ ] Sơ đồ đến phòng [ ] Responsive
**Duyên:** [ ] Thẻ thành viên [ ] Tích điểm, xếp hạng [ ] Voucher và điều kiện [ ] Figma và Design System
**Tùng:** [x] Đăng ký, đăng nhập [x] Phân quyền, hồ sơ [x] QR thanh toán SePay [x] Xác thực webhook [x] Thông báo trên web
**Bình:** [ ] Quản lý và mua combo [ ] Kiểm soát sức chứa [ ] Quản lý sử dụng combo [ ] Admin Dashboard [ ] Thống kê [ ] Kiểm thử tích hợp

---

## Bổ sung từ Quy định đồ án của GV

### Việc cần hỏi GV (gửi sớm, tuần 1)
- [ ] Đề tài HubPass (dịch vụ đặt phòng học) có được chấp thuận không
- [ ] Yêu cầu **Shipping**: chấp nhận "giao đồ uống tới chỗ ngồi" hay miễn/thay thế
- [ ] Có baseline do GV cung cấp không; nếu có, nhóm có bắt buộc dùng không
- [ ] Deadline nộp, lịch báo cáo, tên nhóm `NhomXYZ`

### Việc của cả nhóm
- [ ] Chốt tên nhóm và đặt tên file báo cáo `NhomXYZ.docx`
- [ ] Phân công viết báo cáo (xem bảng đề xuất bên dưới)
- [ ] Tạo bảng đóng góp từng người (cập nhật liên tục trong `PROGRESS.md`)
- [ ] Phân tích ≥3 website tương tự (đặt phòng/co-working/study space) và ghi "học được gì"
- [ ] Soạn danh sách hạn chế của hệ thống hiện tại và giải pháp
- [ ] Soạn slide, kịch bản demo, tập dượt 10–15 phút
- [ ] Chuẩn bị tài khoản demo, dữ liệu mẫu, setup guide, Source inventory
- [ ] Đưa tất cả lên Drive/GitHub và kiểm tra link còn mở
- [ ] Kiểm tra đạo văn (< 20%) trước khi nộp

### Việc của MỖI người (cho module của mình)
- [ ] Viết test case: chức năng chính, dữ liệu biên, trường hợp lỗi; ghi kết quả và lỗi đã sửa
- [ ] Làm checklist bảo mật liên quan module (SQLi, XSS, CSRF, IDOR, validation, secret), chụp minh chứng
- [ ] Viết phần Chương III cho các chức năng của mình, đủ 11 mục (mô tả, requirement, design, DB, flow, source code, giải thích code, before, after, testing, AI)
- [ ] Ghi `AI_USAGE.md` (AI dùng ở đâu, mục đích, phần đã kiểm tra)
- [ ] Chụp ảnh before/after có ngày giờ
- [ ] Tập giải thích code của mình và biết cách sửa nhanh (thêm field, thêm filter, đổi validation, đổi business rule)

### Chia sẻ hiểu biết (vì GV gọi ngẫu nhiên 1 người trình bày cả hệ thống)
- [ ] Tuần 3: mỗi người trình bày module của mình 10 phút cho cả nhóm
- [ ] Tuần 4: tập dượt bảo vệ, đổi người trình bày mỗi lần
- [ ] Tuần 4: mỗi người tự thử "GV yêu cầu sửa code": 1 yêu cầu đơn giản + 1 nâng cao trên module của người khác
- [ ] Cả nhóm đều chạy được chương trình từ đầu trong 1 phút

### Phân công báo cáo *(đề xuất, nhóm điều chỉnh)*
| Phần | Gợi ý phụ trách |
|------|-----------------|
| Bìa, mục lục, bảng đóng góp, định dạng cuối | Bình |
| Chương I Tổng quan | Duyên |
| Chương II: phân tích ≥3 website | Quỳnh |
| Chương II: baseline/kiến trúc/CSDL, 3 flow | Trí, Tùng, Mẫn |
| Chương III | **Mỗi người viết chức năng của mình** |
| Chương IV Kết luận | Bình + cả nhóm |
| Tài liệu tham khảo, phụ lục | Mẫn |
| Slide và kịch bản demo | Quỳnh, Duyên |

### Chức năng bổ sung cần quyết định (xem `PRD.md` mục 9.3)
- [ ] F35 Review/rating (Quỳnh) • [ ] F36 Phòng liên quan, đã xem (Quỳnh) • [ ] F37 Giỏ đặt + gợi ý combo (Trí, Bình) • [ ] F38 Shipping đồ uống (Bình) • [ ] F39 Admin quản lý User, Promotion (Tùng, Duyên)
- [ ] Nâng F30 (thống kê) lên P0 để đủ Dashboard theo yêu cầu GV

---

## Bổ sung: vận hành thật (theo `BUSINESS_RULES.md`)

> Thời gian không phải ràng buộc cứng, nhưng mỗi chức năng vẫn phải có test, giải thích được và có minh chứng. Làm theo thứ tự: P0 trước.

### Trí (booking, cấu hình)
- [ ] F45 Trang cấu hình: giờ mở cửa, ngày đóng cửa, đơn giá, hệ số cao điểm, chính sách hủy, hạn mức phòng 100 chỗ
- [ ] F46 Đặt theo ghế phòng 100 chỗ + sổ sức chứa
- [ ] Giữ chỗ 10 phút + tác vụ nhả chỗ hết hạn; chống trùng lịch có tính giữ chỗ và đệm 10 phút
- [ ] Đặt nhiều loại phòng, gợi ý phòng nhỏ nhất đủ chỗ
- [ ] F42 Logic hủy và đổi lịch theo bậc 24h/2h; tạo yêu cầu hoàn tiền
- [ ] Test đồng thời hai yêu cầu đặt cùng phòng

### Tùng (auth, payment)
- [ ] F49 Phân quyền 4 vai trò; tạo/khóa tài khoản nhân viên; xác minh email; đặt lại mật khẩu
- [ ] F44 Đối soát: thiếu, thừa, sai nội dung, chuyển sau hết hạn, webhook lặp
- [ ] F42 Hoàn tiền: danh sách `REFUND_DUE`, Admin đánh dấu `REFUNDED` kèm mã giao dịch
- [ ] Phần còn lại của mục 10 trong `BUSINESS_RULES.md` – thống nhất phạm vi email nhắc lịch và kiểm tra gửi nhận qua SMTP

### Mẫn (access, log)
- [ ] F40 Màn hình lễ tân: check-in/out, no-show, cấp lại mã (thu hồi mã cũ)
- [ ] F43 Nhật ký hoạt động (audit log) và trang xem cho Admin
- [ ] Quy tắc cửa sổ hiệu lực mã, ân hạn 15 phút, khóa tạm khi quét sai nhiều lần

### Bình (F&B, combo, dashboard)
- [ ] F41 Menu F&B, đơn tại quầy, đơn giao tới phòng/chỗ ngồi, hàng đợi cho nhân viên F&B
- [ ] F47 Ca làm việc: mở/đóng ca, đối soát tiền mặt
- [ ] Combo dùng chung 100 chỗ với đặt theo giờ, không chia hạn mức
- [ ] Dashboard + báo cáo cuối ngày theo `BUSINESS_RULES.md` mục 9

### Quỳnh (giao diện khách)
- [ ] F48 Trang điều khoản, chính sách hủy/hoàn tiền (khớp mục 4), bảo mật, nội quy, FAQ, liên hệ
- [ ] Giao diện đặt phòng theo số người, đếm ngược giữ chỗ, trạng thái đơn
- [ ] Sơ đồ 20 phòng trong cơ sở (một cơ sở duy nhất)

### Duyên (thiết kế, thành viên)
- [ ] Design System cho cả 3 giao diện: khách, lễ tân/F&B (màn hình thao tác nhanh), admin
- [ ] Voucher đủ 6 điều kiện; trả lượt dùng khi đơn hết hạn/hủy; voucher đền bù sự cố

### Cả nhóm
- [ ] Duyệt và chốt các tham số `[CẦN CHỐT]` ở mục 13 của `BUSINESS_RULES.md`
- [ ] Rà lại phân công vì khối lượng Trí và Tùng tăng; cân nhắc chuyển F46/F47 sang người nhẹ hơn
- [ ] Viết kịch bản test vận hành: no-show, quá giờ, thanh toán thiếu/thừa, bảo trì phòng, hoàn tiền

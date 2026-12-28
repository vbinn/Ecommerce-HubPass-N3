# PRD – HubPass / Smart Study Hub

> Cho AI: đây là nguồn sự thật về "xây cái gì, cho ai". Không tự thêm chức năng ngoài file này. Mục nào ghi `[CẦN CHỐT]` thì hỏi người dùng, không tự đoán.

## 1. Sản phẩm
HubPass là website đặt phòng học/làm việc theo giờ, thanh toán tự động, vào phòng bằng mã/QR, kèm combo nước uống + chỗ ngồi khu vực chung, tích điểm thành viên và trang quản trị.

Môn học: Phát triển ứng dụng WEB/TMĐT (bài cuối kỳ, nhóm 6 người).

## 2. Người dùng
- **Khách hàng (Customer):** tìm phòng, đặt, thanh toán, nhận QR, check-in/out, mua combo, tích điểm, dùng voucher.
- **Quản trị (Admin):** quản lý phòng, combo, voucher, xem booking, doanh thu, công suất.

## 3. Luồng chính (phải chạy được từ đầu đến cuối)
Đăng ký/đăng nhập → tìm phòng → xem lịch trống → đặt phòng (không trùng lịch) → áp voucher → thanh toán SePay → nhận mã + QR → check-in → sử dụng → check-out → cộng điểm.

## 4. Quy tắc nghiệp vụ bắt buộc
1. Hai khách không được đặt cùng phòng trong khoảng thời gian chồng lấn, kể cả khi gửi yêu cầu gần như đồng thời.
2. Chỉ cấp QR/mã khi booking hợp lệ và **đã thanh toán**.
3. Chỉ check-in khi đúng mã, đúng thời gian, đã thanh toán.
4. Không ghi nhận một giao dịch thanh toán hai lần; phải khớp số tiền và mã đơn.
5. Mật khẩu phải băm; API key không được đưa vào mã nguồn/commit.
6. Combo có loại theo giờ và loại cả ngày (không giới hạn số giờ trong ngày hoạt động), đều **giới hạn sức chứa** khu vực chung.
7. Voucher phải kiểm tra điều kiện và hạn dùng trước khi giảm giá.
8. Hạng thành viên: Member, Silver, Gold. Điểm chỉ cộng sau khi dịch vụ hoàn tất.

## 5. Phạm vi chức năng (34)
Ưu tiên: **P0** bắt buộc • **P1** mở rộng • **P2** nâng cao.

| Mã | Chức năng | Phụ trách | Ưu tiên |
|----|-----------|-----------|---------|
| F01 | Đăng ký, đăng nhập, đăng xuất | Tùng | P0 |
| F02 | Quản lý thông tin cá nhân | Tùng | P0 |
| F03 | Phân quyền khách hàng và Admin | Tùng | P0 |
| F04 | Trang chủ website | Quỳnh | P0 |
| F05 | Danh sách và chi tiết phòng | Quỳnh | P0 |
| F06 | Tìm kiếm, lọc phòng | Quỳnh | P0 |
| F07 | Quản lý thông tin phòng | Trí | P0 |
| F08 | Kiểm tra lịch phòng trống | Trí | P0 |
| F09 | Đặt phòng và chống trùng lịch | Trí | P0 |
| F10 | Tính chi phí đặt phòng | Trí | P0 |
| F11 | Lịch sử và trạng thái đặt phòng | Trí | P0 |
| F12 | Hủy đặt phòng | Trí | P0 |
| F13 | Thanh toán tự động SePay | Tùng | P0 |
| F14 | Sinh mã xác thực ngẫu nhiên | Mẫn | P0 |
| F15 | Tạo QR Code xác thực | Mẫn | P0 |
| F16 | Check-in | Mẫn | P0 |
| F17 | Check-out | Mẫn | P0 |
| F18 | Theo dõi thời gian sử dụng | Mẫn | P0 |
| F19 | Bản đồ chỉ đường đến cơ sở | Quỳnh | P1 |
| F20 | Sơ đồ hướng dẫn đến phòng | Quỳnh | P1 |
| F21 | Thẻ thành viên điện tử | Duyên | P1 |
| F22 | Tích điểm khách hàng | Duyên | P1 |
| F23 | Xếp hạng thành viên | Duyên | P1 |
| F24 | Quản lý và sử dụng voucher | Duyên | P1 |
| F25 | Quản lý combo nước uống | Bình | P1 |
| F26 | Mua combo kèm chỗ ngồi trong ngày | Bình | P1 |
| F27 | Kiểm soát sức chứa khu vực chung | Bình | P1 |
| F28 | Quản lý sử dụng combo | Bình | P1 |
| F29 | Admin Dashboard | Bình | P0 |
| F30 | Thống kê doanh thu và công suất | Bình | P1 |
| F31 | Gia hạn thời gian đặt phòng | Trí | P1 |
| F32 | Thông báo và nhắc lịch | Tùng | P1 |
| F33 | QR kết nối IoT mở cửa tự động | Mẫn | P2 |
| F34 | Thiết kế UI/UX và Design System chung | Duyên | P0 |

## 6. Ngoài phạm vi (không làm trừ khi nhóm quyết định)
- IoT mở cửa vật lý (chỉ mô phỏng/giao diện giả lập nếu không đủ thiết bị, ngân sách).
- Ứng dụng mobile native.
- Các cổng thanh toán khác ngoài SePay `[CẦN CHỐT: có làm bản thanh toán giả lập dự phòng không]`.

## 7. Tiêu chí thành công
- Luồng chính chạy trọn vẹn, demo được vào cuối tuần 3.
- Mọi chức năng P0 đạt checklist nghiệm thu trong `TASKS.md`.
- Mỗi thành viên có mã nguồn và sản phẩm bàn giao riêng.

## 8. Quyết định chung đã/chưa chốt
- Deadline chính thức: `[CẦN CHỐT]`
- Nơi deploy/demo: `[CẦN CHỐT]`
- Thay đổi phạm vi, công nghệ, kiến trúc hoặc CSDL chung phải được cả nhóm đồng ý rồi mới cập nhật file này.

---

## 9. Yêu cầu BẮT BUỘC theo Quy định đồ án nhóm của GV (TS. Nguyễn Mạnh Tuấn)

> Cho AI: phần này **ưu tiên cao hơn** các mục P1/P2 ở trên. Đây là tiêu chí chấm điểm. Nếu một chức năng P1/P2 làm chậm các mục dưới đây thì phải nhường. Mục `[HỎI GV]` nhóm chưa xác nhận, không tự coi là đã được chấp thuận.

### 9.1 Đề tài và phạm vi
- Đề tài HubPass là **dịch vụ** (đặt phòng học). Quy định cho phép dịch vụ nhưng ghi "sản phẩm/dịch vụ khác phải được GV chấp thuận" → `[HỎI GV: HubPass có được chấp thuận không]`.
- Công nghệ nhóm tự chọn, không bắt buộc ASP.NET Core; **phải giải thích được lý do chọn**.
- Nếu dùng source/baseline có sẵn: chức năng có sẵn **không** tính là chức năng mới của nhóm; phải ghi URL, tác giả, license và phần kế thừa/chỉnh sửa. Không được chỉ đổi logo, màu, hình ảnh, dữ liệu.
- Mục tiêu chấm điểm là **hiểu hệ thống và giải thích được**, không phải số lượng chức năng. Một chức năng làm tốt, có test và giải thích được hơn nhiều chức năng nhóm không hiểu.

### 9.2 Đối chiếu yêu cầu bắt buộc với HubPass

| Yêu cầu của GV | HubPass đáp ứng thế nào | Phụ trách | Tình trạng |
|----------------|-------------------------|-----------|-----------|
| **Payment** ≥1 cổng/sandbox; demo thành công/thất bại/hủy; hiểu request, response, callback, status, xác thực kết quả | SePay (F13) | Tùng | Có. Phải demo cả thất bại, hủy, hết hạn; giải thích được luồng webhook |
| **Shipping**: tính phí hoặc API, địa chỉ giao, trạng thái giao, phí lưu vào đơn | **Chưa có** (HubPass là đặt phòng) | Bình + Tùng | **Thiếu** `[HỎI GV]`. Đề xuất: combo đồ uống "giao tới phòng/chỗ ngồi" có phí phục vụ, địa chỉ = phòng/khu vực, trạng thái `Đang chuẩn bị → Đang giao → Đã giao`. Hoặc xin GV miễn/thay thế |
| **Voucher** kiểm tra: tồn tại, thời gian hiệu lực, điều kiện đơn, mức giảm, số lần dùng, đối tượng | F24 | Duyên | Có, phải đủ 6 kiểm tra |
| **Admin** quản lý: Product, Category, Nhóm sản phẩm, User, Order, Promotion, Voucher | Phòng/combo = Product; loại phòng = Category; booking + combo order = Order | Trí, Bình, Tùng, Duyên | Thiếu: quản lý User (Tùng), quản lý Promotion (Duyên), nhóm sản phẩm. Phải có đủ CRUD |
| **Dashboard**: tổng doanh thu, số đơn, bán chạy, chờ giao/chờ xử lý, số khách | F29, F30 (hiện F30 là P1) | Bình | **Nâng F30 lên P0**; thêm "phòng/combo bán chạy", "đơn chờ xử lý", "số khách" |
| **Responsive**: kiểm tra ≥2 kích thước màn hình | Quỳnh + cả nhóm | Quỳnh | Có minh chứng bằng ảnh chụp |
| **≥3 hiệu ứng tương tác** có mục đích UX | Design System | Duyên, Quỳnh | Cần liệt kê rõ |
| **Home**: slider/khuyến mãi/flash sale, nổi bật/bán chạy, card có giá, giá giảm, % giảm | F04 | Quỳnh | Mở rộng F04 |
| **Product Detail**: thông tin, sản phẩm liên quan, **review/rating** | F05 | Quỳnh | **Thiếu review/rating và phòng liên quan** |
| **Search/Category**: từ khóa, danh mục, sắp xếp, **≥5 thuộc tính lọc** | F06 | Quỳnh | Mở rộng F06: loại phòng, giá, sức chứa, tiện ích, tầng/cơ sở, đánh giá, thời gian trống |
| **Cart/Checkout**: đổi số lượng/xóa, voucher, gợi ý sản phẩm bổ sung, cập nhật tổng | Giỏ đặt phòng + combo, gợi ý combo khi đặt | Trí, Bình, Duyên | **Thiếu giỏ/checkout rõ ràng**; cần luồng "chọn → giỏ → áp voucher → thanh toán" |
| **Customer**: thông tin cá nhân, sản phẩm đã xem/mua, trạng thái đơn, wishlist khi phù hợp | F02, F11 | Tùng, Trí | Thiếu "phòng đã xem/đã đặt" và wishlist (tùy) |
| **Security**: Auth/Authorization, validation, XSS, SQLi, CSRF, IDOR, bảo vệ secret, **kèm minh chứng kiểm tra** | Mỗi module | Tất cả, Tùng điều phối | Chưa có nhiệm vụ riêng, xem `TASKS.md` |
| **Testing**: chức năng chính, dữ liệu biên, trường hợp lỗi; có test case + kết quả + lỗi đã xử lý | Mỗi module | Tất cả, Bình tích hợp | Xem `TASKS.md` |
| **1 Innovation** (điểm cộng, không bắt buộc) | Loyalty/Điểm thưởng (F21–F23) | Duyên | Có sẵn; phải có xử lý thật, có dữ liệu và demo |
| **Git**: lịch sử commit hợp lý, đóng góp mỗi người kiểm chứng được | Theo `RULES.md` | Tất cả | Không commit gộp vào cuối kỳ |
| **AI log**: ghi AI dùng ở đâu, mục đích gì, phần đã kiểm tra/sửa | `AI_USAGE.md` | Tất cả | Bắt buộc có |

### 9.3 Chức năng đề xuất bổ sung (cần nhóm duyệt, không tính vào 34 chức năng gốc)
| Mã | Chức năng | Gợi ý phụ trách | Lý do |
|----|-----------|-----------------|-------|
| F35 | Review và rating phòng (chỉ khách đã dùng được đánh giá) | Quỳnh | Bắt buộc ở Product |
| F36 | Phòng liên quan + lịch sử phòng đã xem | Quỳnh | Bắt buộc ở Product Detail, Customer |
| F37 | Giỏ đặt (phòng + combo), gợi ý combo khi đặt phòng | Trí + Bình | Bắt buộc ở Cart/Checkout |
| F38 | Phí và trạng thái giao đồ uống tới chỗ ngồi (Shipping) | Bình | Bắt buộc Shipping, nếu GV không miễn |
| F39 | Quản lý người dùng và khuyến mãi cho Admin | Tùng, Duyên | Bắt buộc ở Admin |

Để cân bằng khối lượng, nhóm nên **cắt bớt** P1/P2 (gợi ý: F33, F20, F23, F31) thay vì làm hết cả hai phía.

## 10. Báo cáo và bảo vệ (quyết định điểm số)

- Báo cáo nộp bằng **MS Word**, tên file và tên bài nộp LMS là `NhomXYZ` (ví dụ `Nhom01`). Sai tên trừ 1 điểm, sai định dạng trừ 2 điểm.
- **Bảng đóng góp từng thành viên phải chi tiết.** Thiếu hoặc sơ sài thì điểm tối đa 6.
- Cấu trúc: Bìa + phân công → Mục lục → Chương I Tổng quan → Chương II Phân tích (≥3 website tương tự, baseline, **3 flow: Product, Cart, Checkout**, hạn chế) → Chương III Điều chỉnh và phát triển (**quan trọng nhất**; mỗi chức năng đủ 11 mục: mô tả, requirement, design, database, flow, source code, giải thích code, before, after, testing, AI) → Chương IV Kết luận → Tài liệu tham khảo → Phụ lục.
- Phụ lục bắt buộc: GitHub, Website, Database, Setup guide, Demo account, Screenshots, Test cases, AI usage log, Source inventory.
- Link Drive/GitHub/website phải **còn truy cập đến khi có điểm chính thức**, nếu không trừ 3 điểm.
- Đạo văn phải dưới 20%; copy/paste hoặc giống người khác bị 0 điểm.
- Mọi thay đổi lớn sau khi chốt phạm vi phải ghi vào **Change Log** (xem `PROGRESS.md`).

### Buổi bảo vệ (MS Teams)
- GV gọi tên; trong 60 giây không vào được, không mở camera hoặc không có giấy tờ tùy thân thì **0 điểm**.
- GV **chọn ngẫu nhiên 1 sinh viên** trình bày 10–15 phút cả báo cáo và code. Không mở/chạy được chương trình trong 1 phút: SV -5, nhóm -2. Không giải thích được code: SV -2, nhóm -1. Quá giờ: -0.5 điểm/phút.
- Mỗi câu hỏi chỉ 1 người trả lời; trả lời sai trừ 0.5 cho nhóm.
- GV yêu cầu **sửa code ngay**: chức năng đơn giản (thêm field, filter, validation, business rule) và nâng cao (đổi voucher logic, checkout, relationship, sửa lỗi controller/service, API). Không sửa được yêu cầu đơn giản: -1/yêu cầu. Không giải được phần nâng cao: nhóm tối đa 9 điểm.

**Hệ quả:** ai cũng có thể bị gọi trình bày toàn bộ hệ thống, nên **cả 6 người phải hiểu mọi module ở mức luồng chính**, không chỉ module của mình.

## 11. Cơ cấu điểm (để ưu tiên công sức)
Thuyết trình 2đ • Nội dung 5.5–6.5đ (báo cáo 1, phân tích hệ thống 1, chức năng bắt buộc + giao diện 2.75, chỉnh sửa code 0.5, Git + AI log + Testing + Security 1) • Trả lời câu hỏi 0.75đ • Góp ý cho nhóm khác 1đ • Tiếp thu góp ý 15%.

---

## 12. Quyết định mô hình kinh doanh (nhóm đã chốt)
- **Một cơ sở duy nhất.** Không làm đa chi nhánh (bỏ phụ thuộc `branches` nhiều cơ sở; vẫn lưu thông tin cơ sở để hiển thị bản đồ).
- **Đặt qua hệ thống phải thanh toán trước.**
- **Có nhân viên (Staff):** lễ tân và nhân viên hỗ trợ bán đồ ăn, nước.
- **Danh mục phòng (20 không gian):** 1 phòng 100 chỗ (đặt theo ghế), 1 phòng họp 30, 1 phòng họp 20, 2 phòng 10 người, 3 phòng 6 người, 4 phòng 2 người, 8 phòng 1 người. Chi tiết và cách đặt: xem `BUSINESS_RULES.md` mục 1.
- **Quy tắc vận hành đầy đủ** (giữ chỗ, hủy/hoàn tiền, no-show, quá giờ, thanh toán lệch, F&B, ca làm việc, phân quyền) nằm trong **`BUSINESS_RULES.md`**. Nếu mâu thuẫn với PRD ở phần vận hành thì `BUSINESS_RULES.md` thắng.

## 13. Chức năng bổ sung cho bản vận hành thật *(đề xuất, nhóm duyệt)*
| Mã | Chức năng | Gợi ý phụ trách | Ưu tiên |
|----|-----------|-----------------|---------|
| F40 | Màn hình lễ tân: booking walk-in, check-in/out tại quầy, no-show, cấp lại mã | Mẫn + Trí | P0 |
| F41 | Bán F&B (POS tại quầy + đơn giao tới phòng/chỗ ngồi, hàng đợi cho nhân viên) | Bình | P0 |
| F42 | Hủy, đổi lịch, hoàn tiền theo chính sách (yêu cầu hoàn, đánh dấu đã hoàn) | Trí + Tùng | P0 |
| F43 | Nhật ký hoạt động (audit log) | Mẫn | P1 |
| F44 | Đối soát giao dịch: thiếu/thừa/chưa khớp | Tùng | P0 |
| F45 | Cấu hình hệ thống: giờ mở cửa, giá, hệ số cao điểm, chính sách hủy, hạn mức | Trí | P0 |
| F46 | Đặt theo ghế phòng 100 chỗ + sổ sức chứa dùng chung với combo | Trí + Bình | P0 |
| F47 | Ca làm việc và đóng quầy (đối soát tiền mặt) | Bình | P1 |
| F48 | Trang nội dung: điều khoản, chính sách hủy, bảo mật, nội quy, FAQ, liên hệ | Quỳnh | P0 |
| F49 | Xác minh email, đặt lại mật khẩu, quản lý tài khoản nhân viên và phân quyền | Tùng | P0 |

Khối lượng của Tùng và Trí tăng nhiều; nhóm nên rà lại phân công (xem `TASKS.md`).

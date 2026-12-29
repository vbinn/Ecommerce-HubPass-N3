# ARCHITECTURE – HubPass

> Cho AI: không đổi công nghệ, cấu trúc thư mục hay tên bảng/endpoint dùng chung khi chưa có xác nhận của cả nhóm. Mục `[CẦN CHỐT]` phải hỏi người dùng. Phần đánh dấu *(đề xuất)* là gợi ý khởi điểm, nhóm có thể sửa.

## 1. Công nghệ
| Lớp | Lựa chọn |
|-----|----------|
| Frontend | HTML + Nunjucks, cú pháp Jinja (render phía server), CSS tự viết, JavaScript thuần (`static/js`) – *đề xuất kèm mã nguồn, nhóm xác nhận* |
| Backend | Node.js 22.13+, Express 4 (lớp `routes` + lớp `services`) – *cần cả nhóm xác nhận theo `RULES.md`* |
| Cơ sở dữ liệu | SQLite (file `instance/hubpass.db`), giao dịch `BEGIN IMMEDIATE` |
| Thanh toán | SePay (QR chuyển khoản + webhook) |
| Triển khai | Chạy localhost bằng VS Code (`npm start` trong `backend-node/`); triển khai thật `[CẦN CHỐT]` |
| Quản lý mã nguồn | GitHub, nhánh theo chức năng, Pull Request + review chéo |

## 2. Cấu trúc thư mục *(theo đề xuất phân công, điều chỉnh theo framework)*
```
HubPass/
├── README.md
├── PRD.md  ARCHITECTURE.md  DESIGN.md  RULES.md  TASKS.md  PROGRESS.md
├── AGENTS.md            # trỏ AI tới các file trên
├── AI_USAGE.md          # ghi lại việc dùng AI
├── docs/
├── frontend/
├── database/
├── tests/
└── backend/modules/
    ├── booking/     (Trí)
    ├── access/      (Mẫn)
    ├── location/    (Quỳnh)
    ├── loyalty/     (Duyên)
    ├── auth/        (Tùng)
    ├── payment/     (Tùng)
    ├── combo/       (Bình)
    └── dashboard/   (Bình)
```
Quy tắc: mỗi người chỉ sửa trong module của mình. Cần sửa module người khác thì tạo Issue hoặc nhờ người đó.

## 3. Module và cơ sở dữ liệu phụ trách
| Module | Chủ | Bảng |
|--------|-----|------|
| Booking & Room | Trí | `rooms`, `room_types`, `bookings` |
| Smart Access & IoT | Mẫn | `access_codes`, `checkin_logs`, `iot_devices` (nếu làm) |
| Customer UI & Map | Quỳnh | `branches`, `floor_maps` (phối hợp Trí về `rooms`) |
| Membership & Loyalty | Duyên | `membership_tiers`, `loyalty_transactions`, `vouchers`, `voucher_usages` |
| Auth & Payment | Tùng | `users`, `payments`, `notifications` |
| Combo & Dashboard | Bình | `combos`, `combo_orders`, `study_areas`, `area_sessions` |

Bảng của ai thì người đó quyết định cấu trúc; thay đổi ảnh hưởng người khác phải báo trước.

## 4. Luồng dữ liệu chính
```
Customer ──> Auth (Tùng) ──> Danh sách/tìm phòng (Quỳnh)
         ──> Kiểm tra lịch + Đặt phòng (Trí)  ──> bookings: PENDING
         ──> Voucher (Duyên) tính giảm giá
         ──> Thanh toán SePay (Tùng): QR chuyển khoản
SePay ──webhook──> payments: xác minh số tiền + mã đơn ──> bookings: PAID
PAID ──> Sinh mã + QR (Mẫn) ──> Check-in (Mẫn) ──> Check-out (Mẫn)
Check-out ──> Cộng điểm (Duyên) ──> Dashboard thống kê (Bình)
```

## 5. Hợp đồng dữ liệu giữa các module *(đề xuất, cần nhóm chốt ở tuần 1)*
| Cặp | Nội dung phải thống nhất |
|-----|--------------------------|
| Trí – Tùng | Mã đơn, số tiền, trạng thái thanh toán |
| Tùng – Mẫn | Điều kiện cấp QR sau thanh toán |
| Trí – Mẫn | Thời gian đặt, check-in/out |
| Quỳnh – Trí | Phòng trống và giao diện đặt phòng |
| Duyên – Tùng | Voucher áp trước thanh toán |
| Duyên – Quỳnh | Component chung |
| Bình – Tùng | Thanh toán combo |
| Bình – Mẫn | Check-in/out khu vực chung |

Trạng thái booking *(đề xuất)*: `PENDING` → `PAID` → `CHECKED_IN` → `COMPLETED`; nhánh phụ: `CANCELLED`, `EXPIRED`.
Mọi trường thời gian lưu cùng một chuẩn múi giờ `[CẦN CHỐT]`.

## 6. Quy ước API *(đề xuất, Tùng soạn bản chính thức)*
- Prefix: `/api/<module>/...`
- Phản hồi thống nhất dạng JSON: thành công `{ "success": true, "data": ... }`, lỗi `{ "success": false, "error": { "code": "...", "message": "..." } }`.
- Mọi endpoint của khách yêu cầu đăng nhập; endpoint admin yêu cầu quyền Admin.
- Lỗi chống trùng lịch trả mã riêng (ví dụ `BOOKING_CONFLICT`).

## 7. Bảo mật
- Băm mật khẩu, không lưu mật khẩu thô.
- API key SePay và mọi bí mật để trong biến môi trường (`.env`), `.env` nằm trong `.gitignore`, chỉ commit `.env.example`.
- Webhook SePay phải xác minh nguồn và chống xử lý trùng giao dịch.
- Chống trùng lịch phải xử lý ở tầng dữ liệu (transaction/ràng buộc), không chỉ kiểm tra ở giao diện.

## 8. Kiểm thử
- Mỗi người viết test case cho module mình (thư mục `tests/`).
- Bình phụ trách test luồng end-to-end qua 6 module.

---

## 9. Yêu cầu kỹ thuật theo Quy định đồ án của GV

- Công nghệ **nhóm tự chọn** (ASP.NET Core, PHP/Laravel, Node.js, Python…; frontend thuần/Bootstrap/Tailwind/React/Vue…; CSDL SQL Server/MySQL/PostgreSQL/MongoDB…). Không được đánh giá cao vì dùng công nghệ khó; chấm chất lượng, hiểu biết, tích hợp, bảo mật, kiểm thử, khả năng bảo vệ.
- Backend phải **có cấu trúc rõ ràng, xử lý nghiệp vụ ở phía server**; CSDL có quan hệ/truy vấn phù hợp; frontend responsive, kết nối đúng backend.
- Nếu chọn công nghệ ngoài danh sách ví dụ: phải trình bày lý do và có thể cần GV chấp thuận.
- Lý do chọn công nghệ (điền khi chốt, dùng cho Chương II): `[CẦN CHỐT]`
- Nguồn code/baseline bên ngoài (nếu có): URL `[ ]`, tác giả `[ ]`, license `[ ]`, phần kế thừa/chỉnh sửa `[ ]`. Nguồn không rõ quyền sử dụng không được làm nền tảng chính.

### Dịch vụ bên ngoài (mỗi dịch vụ phải nêu nguồn, mục đích, cách tích hợp, xử lý lỗi)
| Dịch vụ | Mục đích | Người phụ trách | Xử lý lỗi |
|---------|----------|-----------------|-----------|
| SePay | Thanh toán chuyển khoản, webhook | Tùng | Giao dịch sai tiền/sai mã, trùng, quá hạn, webhook lỗi |
| Bản đồ `[CẦN CHỐT]` | Chỉ đường đến cơ sở | Quỳnh | Không tải được bản đồ thì hiện địa chỉ + liên kết |
| Email/thông báo `[CẦN CHỐT]` | Xác nhận, nhắc lịch | Tùng | Gửi lỗi thì ghi log, thử lại |

### Giải thích luồng (để viết báo cáo và trả lời GV)
Mỗi module phải giải thích được: **giao diện → backend/API → CSDL → trả ngược về giao diện**. Ba luồng chính cần giải thích sâu (tương ứng Product / Cart / Checkout của GV):
1. **Phòng (Product):** danh sách → chi tiết → lịch trống.
2. **Giỏ đặt (Cart):** chọn phòng + khung giờ (+ combo) → kiểm tra trùng lịch → áp voucher → tính tổng.
3. **Thanh toán (Checkout):** tạo giao dịch → SePay → webhook xác minh → cập nhật trạng thái → cấp mã/QR.

### Checklist bảo mật (mỗi người áp dụng cho module mình, có minh chứng)
| Rủi ro | Biện pháp cần có | Minh chứng |
|--------|------------------|-----------|
| SQL Injection | Truy vấn tham số hóa/ORM, không ghép chuỗi | Thử nhập chuỗi tấn công vào ô tìm kiếm/đăng nhập, ảnh chụp kết quả |
| XSS | Escape dữ liệu hiển thị (đánh giá, tên, ghi chú) | Thử nhập `<script>` vào review/hồ sơ |
| CSRF | Token chống CSRF cho form/POST | Gửi request thiếu token bị từ chối |
| IDOR | Kiểm tra quyền sở hữu (user chỉ xem booking/QR của mình) | Đổi ID trên URL/API sang của người khác bị từ chối |
| Authentication/Authorization | Băm mật khẩu, phân quyền Customer/Admin ở backend | Customer vào được trang admin phải bị chặn |
| Validation | Kiểm tra dữ liệu đầu vào ở backend (giờ, tiền, voucher) | Test với dữ liệu biên và sai định dạng |
| Secret | `.env`, không commit khóa SePay/DB | Quét repo không thấy khóa |
| Webhook | Xác minh nguồn, số tiền, mã đơn, chống xử lý trùng | Gửi webhook giả/lặp lại |

### Tài liệu cần lưu để nộp
Setup guide (cách chạy), tài khoản demo (Customer, Admin), dữ liệu mẫu và nguồn tạo (không dùng dữ liệu thật của người dùng), Source inventory (danh sách nguồn code/thư viện/API).

---

## 10. Bổ sung theo `BUSINESS_RULES.md`

### Trạng thái chuẩn *(thay cho bản đề xuất ở mục 5)*
- Booking: `PENDING_PAYMENT`, `CONFIRMED`, `IN_USE`, `COMPLETED`, `EXPIRED`, `NO_SHOW`, `CANCELLED_BY_CUSTOMER`, `CANCELLED_BY_FACILITY`.
- Thanh toán: `UNPAID`, `PAID`, `UNDERPAID`, `OVERPAID`, `REFUND_DUE`, `REFUNDED`.
- Đơn F&B: `NEW`, `PREPARING`, `SERVED`, `CANCELLED`.
- Phòng: `ACTIVE`, `MAINTENANCE`, `HIDDEN`.
- Vai trò: `CUSTOMER`, `RECEPTION`, `FNB_STAFF`, `ADMIN`.

### Bảng dữ liệu bổ sung *(đề xuất; chủ bảng quyết định cấu trúc)*
| Bảng | Mục đích | Chủ |
|------|----------|-----|
| `rooms.booking_mode` (`EXCLUSIVE`/`SEAT`), `rooms.capacity`, `rooms.status` | Phân biệt phòng đặt nguyên phòng và đặt theo ghế | Trí |
| `capacity_ledger` (hoặc truy vấn tính từ `bookings`/`combo_orders`) | Sổ sức chứa phòng 100 chỗ dùng chung booking ghế và combo | Trí + Bình |
| `bookings.expires_at`, `bookings.created_by`, `bookings.channel` (`ONLINE`/`WALK_IN`) | Giữ chỗ 10 phút, biết ai tạo | Trí |
| `settings`, `pricing_rules`, `closed_dates` | Tham số cấu hình, giá, hệ số, ngày đóng cửa | Trí |
| `refunds` | Yêu cầu hoàn tiền, số tiền, trạng thái, mã giao dịch hoàn | Tùng |
| `payment_unmatched` hoặc `payments.status = UNMATCHED` | Giao dịch chưa khớp cần đối soát | Tùng |
| `roles`, `users.role` | Phân quyền 4 vai trò | Tùng |
| `fnb_items`, `fnb_orders`, `fnb_order_items` | Menu và đơn F&B, vị trí giao | Bình |
| `shifts`, `shift_cash_counts` | Ca làm việc và đối soát tiền mặt | Bình |
| `audit_logs` | Nhật ký hoạt động (ai, lúc nào, trước/sau, lý do) | Mẫn |

### Chống trùng lịch với giữ chỗ
- Phép kiểm tra chồng lấn phải tính: booking `CONFIRMED`, `IN_USE` và `PENDING_PAYMENT` **chưa hết hạn**, cộng đệm dọn phòng.
- Thực hiện trong một **transaction** (hoặc ràng buộc ở CSDL), không chỉ kiểm tra ở giao diện. Phải có test mô phỏng hai yêu cầu đồng thời.
- Tác vụ nền định kỳ chuyển `PENDING_PAYMENT` quá hạn sang `EXPIRED`.

### Vận hành
- Tác vụ nền: nhả giữ chỗ hết hạn, nhắc lịch, đánh dấu quá hạn.
- Sao lưu CSDL hằng ngày; ghi log lỗi; cảnh báo khi webhook thanh toán lỗi.
- Tách môi trường thử (SePay sandbox) và môi trường chạy thật; secret chỉ trong biến môi trường.


---

## 11. Bản mã nguồn đã có (xem `README.md`)

Cấu trúc thực tế khác sơ đồ thư mục đề xuất ở mục 2:
`backend-node/src/services/` chứa nghiệp vụ, `backend-node/src/routes/` chứa route, `hubpass/templates/` + `hubpass/static/` là giao diện, `hubpass/schema.sql` là cấu trúc CSDL, `backend-node/test/` là kiểm thử, `docs/` là ERD/API/luồng/bảo mật.

**Lý do chọn công nghệ (dùng cho Chương II):** Node.js + Express + SQLite chỉ cần cài ba thư viện, chạy trên máy cá nhân trong vài phút, dùng cùng ngôn ngữ JavaScript cho cả frontend và backend, cấu trúc rõ ràng (route → service → CSDL) nên từng thành viên đọc và giải thích được; SQLite hỗ trợ giao dịch ghi tuần tự nên chống trùng lịch đúng khi hai người đặt cùng lúc; Nunjucks tự escape chống XSS. Hạn chế: SQLite hợp một máy chủ; muốn mở rộng cần PostgreSQL/MySQL.

**Điểm khác với đề xuất ban đầu**
- Trạng thái booking dùng bộ trạng thái ở mục 10 (có `IN_USE`, `NO_SHOW`, …).
- Ưu đãi hạng thành viên và khuyến mãi **không cộng dồn**: lấy mức cao hơn, sau đó mới trừ voucher.
- Đổi lịch chỉ cho khung giờ giá bằng hoặc thấp hơn (phần chênh được hoàn); gia hạn thu thêm tiền ngay.
- Hoàn tiền: hệ thống tạo yêu cầu, admin chuyển khoản thủ công và nhập mã giao dịch.
- Combo và ghế đặt theo giờ dùng chung sổ sức chứa phòng 100 chỗ (chung một quỹ 100 ghế, không chia hạn mức).

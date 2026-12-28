# HubPass – Hệ thống đặt phòng học / làm việc theo giờ

Website đặt phòng học, phòng họp và chỗ ngồi theo giờ: thanh toán trước bằng QR chuyển khoản (SePay), nhận mã QR để check-in, combo chỗ ngồi kèm đồ uống, bán đồ ăn/nước, thành viên và điểm thưởng, quầy lễ tân, ca làm việc và trang quản trị.

**Công nghệ:** Node.js 22.13+ · Express 4 · SQLite (`node:sqlite` có sẵn trong Node) · Nunjucks (template cú pháp Jinja) · JavaScript thuần · CSS tự viết (Design System). Chỉ 3 thư viện: `express`, `nunjucks`, `nodemailer`. Mã QR do chính dự án tạo (`backend-node/src/qr.js`).

> ⚠️ Công nghệ này được dựng với hỗ trợ của công cụ AI. Nhóm cần **chốt và giải thích lý do** trong báo cáo (Chương II).

---

## 1. Chạy trên localhost bằng VS Code

Yêu cầu: **Node.js 22.13 trở lên** (kiểm tra bằng `node -v`, tải bản LTS tại nodejs.org).

```bash
# 1. Mở thư mục HubPass bằng VS Code (File → Open Folder)
# 2. Mở Terminal (Ctrl+`)
cd backend-node
npm install        # chỉ lần đầu
npm start
```

Mở trình duyệt: **http://127.0.0.1:5000**. Lần chạy đầu tự tạo CSDL `instance/hubpass.db` kèm dữ liệu mẫu.

Gỡ lỗi trong VS Code: mở **Run and Debug** (Ctrl+Shift+D) → chọn **“HubPass: chạy server”** → F5. Đặt breakpoint trong `backend-node/src/services/*.js` để xem luồng chạy.

Đặt lại dữ liệu mẫu (xóa dữ liệu cũ, tắt server trước): `npm run reset-db` trong thư mục `backend-node`.

Xem và quản lý CSDL bằng DBeaver: `docs/DBEAVER.md`, câu SQL mẫu ở `database/dbeaver_queries.sql`.

### Tài khoản mẫu (mật khẩu `HubPass@123`)
| Vai trò | Email | Vào đâu |
|---|---|---|
| Khách (hạng Silver) | khach@hubpass.local | `/me` |
| Khách mới (chưa có đơn) | khach2@hubpass.local | `/me` |
| Khách hạng Gold | vip@hubpass.local | `/me` |
| Lễ tân | letan@hubpass.local | `/staff` |
| Nhân viên đồ ăn/nước | fnb@hubpass.local | `/staff/fnb` |
| Quản trị | admin@hubpass.local | `/admin` |

Đổi mật khẩu các tài khoản này (hoặc xóa dữ liệu mẫu) trước khi cho người ngoài truy cập.

### Thử nhanh toàn bộ luồng (5 phút)
1. Đăng nhập **khach@hubpass.local** → **Phòng** → chọn phòng → chọn ngày, giờ trên lịch → *Tiếp tục đặt phòng* → nhập voucher `HUBPASS20K` → *Tiếp tục thanh toán*.
2. Ở trang thanh toán, chọn **VietQR** hoặc **SePay Checkout Sandbox**. Khi demo cục bộ, có thể mở **Mô phỏng Webhook SePay** và bấm **Chuyển đủ tiền**. Sau khi backend xác nhận thanh toán, trang tự chuyển đến **vé QR + mã 8 ký tự**.
3. Đăng nhập **letan@hubpass.local** → **Quầy lễ tân**. Đơn tương lai chưa đến giờ check-in (mở trước giờ bắt đầu 15 phút) nên sẽ báo “Chưa đến giờ”. Để thử check-in ngay, đặt phòng cho khung giờ gần hiện tại, hoặc xem phần “Tua đồng hồ” dưới đây.
4. **Khách vãng lai:** lễ tân → *Khách vãng lai* → *Ca làm việc* (mở ca trước) → tạo đơn thu tiền mặt.
5. **Admin** → Dashboard, *Đối soát*, *Hoàn tiền*, *Cấu hình*, *Nhật ký*.

### Tua đồng hồ để thử check-in / quá giờ / không đến
Khi viết test, dùng `goTo(...)` trong `backend-node/test/helper.js` (gọi `clock.setOffset`). Xem ví dụ trong `backend-node/test/hubpass.test.js`.

---

## 2. Cấu hình thử nghiệm SePay (F13)

**Chỉ dùng dữ liệu và giao dịch giả lập. Không chuyển tiền thật.**

1. Nếu chưa có `.env`, sao chép từ `.env.example`. Trước khi mở cổng công khai, đặt `DEV_SIMULATOR=0`, `SHOW_DEV_LINKS=0` và khởi động lại backend. Không đưa `.env` lên GitHub.
2. Trong [VS Code Dev Tunnels](https://code.visualstudio.com/docs/debugtest/port-forwarding), mở **Ports → Forward a Port**, nhập `5000`, nhấp phải vào cổng và chọn **Port Visibility → Public**. Đặt `BASE_URL` bằng URL HTTPS công khai. Trên SePay, ghép URL này với từng đường dẫn dưới đây để gửi thông báo về backend.
3. **VietQR Test Mode – `/webhooks/sepay`**. Cấu hình ngân hàng, tài khoản gốc và tiền tố mã thanh toán theo mẫu. Chỉ điền `SEPAY_VA` khi dùng tài khoản ảo. Backend xác thực Webhook bằng API Key, kiểm tra tài khoản gốc, VA nếu có, mã thanh toán và số tiền nhận.
4. **SePay Checkout Sandbox – `/webhooks/sepay-ipn`**. Chọn môi trường `sandbox`, cấu hình Merchant và IPN Secret Key riêng. Backend xác thực IPN, đối chiếu mã hóa đơn, số tiền và trạng thái giao dịch. Nếu IPN đến chậm khi khách quay lại, backend tra cứu đơn qua REST API và đối chiếu mã giao dịch để tránh ghi nhận trùng.

**Kiểm thử:** Khởi động lại backend sau khi cấu hình, mở HubPass qua URL HTTPS và tạo một đơn đặt phòng riêng cho mỗi phương thức.

- **VietQR:** kiểm tra QR, số tiền và mã thanh toán. Trong SePay Test Mode, mô phỏng giao dịch tiền vào đúng tài khoản, số tiền và nội dung. Kiểm tra Webhook trả HTTP 200.
- **Checkout:** chọn SePay Checkout, hoàn tất thanh toán giả lập trên Sandbox và quay lại HubPass. Kiểm tra đơn chỉ được xác nhận một lần, kể cả khi IPN đến sau kết quả REST.

Với cả hai phương thức, kiểm tra trạng thái thanh toán chuyển sang `PAID`, đơn đặt phòng chuyển sang `CONFIRMED` và HubPass tự mở trang thành công có vé QR check-in. Đóng cổng Public khi thử xong.

**Tài liệu SePay:** [VietQR](https://developer.sepay.vn/vi/tien-ich-khac/tao-qr-code) · [Webhook](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook) · [IPN](https://developer.sepay.vn/vi/cong-thanh-toan/IPN) · [REST API tra cứu đơn hàng](https://developer.sepay.vn/vi/cong-thanh-toan/API/don-hang/chi-tiet-don-hang).

---

## 3. Cấu trúc thư mục và phân module cho 6 thành viên

```
HubPass/
├── .env.example  .gitignore  .vscode/
├── PRD.md  BUSINESS_RULES.md  ARCHITECTURE.md  DESIGN.md  RULES.md  TASKS.md  PROGRESS.md  AI_USAGE.md
├── docs/                       # ERD, API, luồng xử lý, bảo mật, test case, kết quả test
├── database/                   # câu SQL mẫu cho DBeaver
├── instance/                   # CSDL hubpass.db (tự tạo khi chạy, không đưa lên Git)
├── hubpass/                    # GIAO DIỆN VÀ CẤU TRÚC CSDL
│   ├── schema.sql
│   ├── templates/              # HTML
│   └── static/                 # css/app.css (Design System), js/*.js
└── backend-node/               # BACKEND
    ├── server.js  package.json
    ├── scripts/                # reset-db.js, send-webhook.js
    ├── test/                   # kiểm thử tự động
    └── src/
        ├── app.js              # tạo app, phiên, CSRF, trang lỗi
        ├── config.js  clock.js  db.js  seed.js  security.js  qr.js  charts.js  templates.js
        ├── services/           # NGHIỆP VỤ (không phụ thuộc giao diện)
        └── routes/             # ROUTE (nhận request, gọi service, trả template)
```

Trong các bảng dưới, `services/` và `routes/` nằm trong `backend-node/src/`; `templates/` và `static/` nằm trong `hubpass/`.

| Thành viên | Module | Tệp chính |
|---|---|---|
| **Trí** – Đặt phòng | Lịch trống, chống trùng lịch, giá, hủy/đổi lịch/gia hạn, cấu hình | `services/availability.js`, `bookings.js`, `pricing.js`, `settings.js`; `admin.js` (phòng, giá, cấu hình) |
| **Mẫn** – Truy cập | Mã, QR, check-in/out, nhật ký, IoT mô phỏng, audit log | `services/access.js`, `audit.js`, `qr.js`; `staff.js` (check-in), `api.js` (IoT) |
| **Quỳnh** – Giao diện khách | Trang chủ, tìm/lọc, chi tiết, đánh giá, bản đồ, sơ đồ, trang chính sách | `routes/public.js`, `templates/public/`, `templates/pages/`, `static/js/booking.js` |
| **Duyên** – Thành viên & thiết kế | Voucher, điểm, hạng, thẻ thành viên, Design System | `services/loyalty.js`, `vouchers.js`; `static/css/app.css`; `templates/customer/membership.html` |
| **Tùng** – Tài khoản & thanh toán | Đăng ký/đăng nhập, hồ sơ, phân quyền, SePay, webhook, đối soát, hoàn tiền, thông báo và nhắc lịch | `routes/auth.js`, `customer.js`, `pay.js`, `services/payments.js`, `notify.js`, `jobs.js`, `security.js` |
| **Bình** – Combo, F&B, báo cáo | Combo, đồ ăn/nước, ca làm việc, dashboard, kiểm thử tích hợp | `services/combos.js`, `fnb.js`, `shifts.js`, `reports.js`, `jobs.js`; `charts.js`; `backend-node/test/` |

---

## 4. Đọc code theo thứ tự này

GV sẽ chọn ngẫu nhiên một bạn trình bày **cả hệ thống** và yêu cầu **sửa code tại chỗ**, nên mọi người cần hiểu toàn bộ luồng chính.

1. `docs/FLOWS.md` – 3 luồng Phòng / Giỏ đặt / Thanh toán, kèm tên hàm.
2. `hubpass/schema.sql` và `docs/ERD.md`.
3. `services/availability.js` → `services/bookings.js::createHold` → `services/payments.js::handleSepay`.
4. `backend-node/test/hubpass.test.js` (chạy được, đọc như tài liệu hành vi).

### Bài tập tự kiểm tra (giống yêu cầu sửa code của GV)
| Yêu cầu | Chỗ sửa | Cách kiểm tra |
|---|---|---|
| Đổi thời gian giữ chỗ từ 10 sang 15 phút | Admin → Cấu hình `hold_minutes` (không cần sửa code) | Đặt phòng, xem đếm ngược |
| Thêm bậc hoàn tiền 80% khi hủy trước 12 giờ | `services/bookings.js::refundPct` + trang `pages/refund-policy.html` | Viết thêm test trong `hubpass.test.js` |
| Thêm bộ lọc “có máy chiếu” dạng nút | `routes/public.js::rooms` + `templates/public/rooms.html` | Mở `/rooms` |
| Thêm trường “Ghi chú nội bộ” cho phòng | `schema.sql` (xóa DB rồi chạy lại), `routes/catalog.js` (mục `rooms`) | Sửa phòng trong Admin |
| Voucher chỉ dùng được vào cuối tuần | `services/vouchers.js::validate` | Test mới trong `hubpass.test.js` |
| Đổi hệ số điểm thưởng theo hạng | Admin → Hạng thành viên | Check-out một đơn, xem điểm |
| Sửa lỗi cố ý: bỏ kiểm tra `payment_status == 'PAID'` ở check-in | `services/access.js::checkInBooking` | Viết một test: đơn thanh toán thiếu thì check-in phải bị từ chối |

---

## 5. Kiểm thử

```bash
cd backend-node
npm test
```
Các test chạy trên CSDL tạm. Xem [danh sách và kết quả kiểm thử](docs/TEST_CASES.md) và [kiểm tra bảo mật](docs/SECURITY.md).

---

## 6. Giới hạn đã biết (nói thật để nhóm không bị bất ngờ khi bảo vệ)

- **Đã kiểm thử bằng công cụ AI** trên Linux (Node.js 22) với trình duyệt giả lập. **Chưa chạy thử trên Windows/macOS, chưa có người dùng thật kiểm tay, chưa kiểm thử tải.** Nhóm phải tự chạy, thao tác và chụp minh chứng có ngày giờ.
- **SePay:** kết quả Test Mode chưa đủ để xác nhận toàn bộ luồng Checkout Sandbox hoặc khả năng vận hành Live.
- **Hoàn tiền thủ công:** hệ thống ghi yêu cầu, admin chuyển khoản và nhập mã giao dịch.
- **IoT chỉ mô phỏng** (`/staff/door`, `POST /api/iot/open`). Chưa có phần cứng.
- **Email** mặc định chỉ ghi vào Admin → Hộp thư email và in ra console; cấu hình SMTP để gửi thật.
- **Quét QR bằng camera** cần trình duyệt hỗ trợ `BarcodeDetector` (Chrome/Edge); trình duyệt khác nhập mã tay.
- **Bản đồ** dùng khung nhúng OpenStreetMap và liên kết Google Maps, cần Internet. **Phông chữ** tải từ Google Fonts (có phương án dự phòng).
- **SQLite + một máy chủ:** đủ cho một cơ sở nhỏ; muốn nhiều máy chủ cần đổi CSDL (PostgreSQL/MySQL) và giới hạn tốc độ dùng Redis.
- **Dữ liệu mẫu** (giá, tên, voucher, 21 ngày lịch sử đơn và đánh giá) chỉ để minh họa; giá và chính sách cần nhóm chốt. Trang pháp lý chưa được luật sư rà soát.
- **Đây là mã do AI viết.** Theo quy định đồ án: phải đọc hiểu, tự kiểm chứng, ghi vào `AI_USAGE.md`, không trình bày như sản phẩm tự viết nếu không hiểu. Không sao chép nguyên cho bài cá nhân.

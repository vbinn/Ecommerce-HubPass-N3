# HubPass – backend Node.js

Phần xử lý phía máy chủ của HubPass. Giao diện nằm ở `../hubpass/templates` và `../hubpass/static`, cấu trúc CSDL ở `../hubpass/schema.sql`, dữ liệu ở `../instance/hubpass.db`, cấu hình ở `../.env`.

## 1. Chạy trong VS Code

Cần **Node.js 22.13 trở lên** (kiểm tra: `node -v`, tải bản LTS tại nodejs.org).

Mở thư mục `HubPass` trong VS Code → **Terminal → New Terminal**:

```bash
cd backend-node
npm install        # chỉ lần đầu
npm start
```

Mở http://127.0.0.1:5000 và đăng nhập như cũ, mật khẩu `HubPass@123`:
`khach@hubpass.local`, `letan@hubpass.local`, `fnb@hubpass.local`, `admin@hubpass.local`.

| Lệnh | Tác dụng |
|---|---|
| `npm start` | Chạy server |
| `npm run dev` | Chạy và tự khởi động lại khi sửa file `.js` |
| `npm test` | Chạy kiểm thử (dùng CSDL tạm, không đụng dữ liệu của bạn) |
| `npm run reset-db` | **Xóa** CSDL và tạo lại dữ liệu mẫu (tắt server trước) |
| `npm run webhook -- <MÃ> <SỐ_TIỀN>` | Gửi webhook SePay giả (cần `SEPAY_API_KEY` trong `.env`) |

- Báo "Cổng 5000 đang bận": tắt cửa sổ `npm start` khác đang chạy, hoặc thêm `PORT=5001` vào `.env`.
- Sửa file trong `hubpass/templates` thì cần khởi động lại server để thấy thay đổi.
- DBeaver vẫn mở được `instance/hubpass.db` như trước.

## 2. Đối chiếu với bản Python cũ

Mã Python đã được bỏ khỏi dự án. Bảng này giúp mỗi thành viên tìm phần mình từng phụ trách.

| Python (`hubpass/`) | Node.js (`backend-node/src/`) |
|---|---|
| `__init__.py`, `../run.py` | `app.js`, `../server.js` |
| `config.py`, `db.py`, `clock.py`, `security.py` | cùng tên `.js` |
| `qr.py`, `charts.py`, `seed.py` | cùng tên `.js` |
| `services/<tên>.py` | `services/<tên>.js` |
| `blueprints/<tên>.py` | `routes/<tên>.js` (`_helpers.py` → `helpers.js`) |
| `ENT` trong `blueprints/admin.py` | `routes/catalog.js` |
| Flask / Jinja2 / sqlite3 | Express / Nunjucks (`templates.js`) / `node:sqlite` có sẵn trong Node |

`py.js` giữ cách làm tròn tiền và in số của Python. `context.js` thay cho `g`, `request`, `session`, `flash`.

## 3. Một yêu cầu đi qua những đâu

`server.js` → `app.js` (nạp phiên, kiểm tra CSRF) → `routes/*.js` (đọc form, phân quyền) → `services/*.js` (nghiệp vụ, SQL) → `hubpass/templates/*.html`

```js
// routes/customer.js – mẫu một route
const cancelBooking = onBooking((c, b) => {                  // c: yêu cầu hiện tại, b: đơn của chính khách
  const refund = bookings.cancel(b, c.user, false, text(c.form, 'reason', 200));
  flash(`Đã hủy đơn. Hoàn tiền dự kiến: ${clock.vnd(refund)}.`, 'success');
});
post('/me/bookings/:code/cancel', cancelBooking);            // đã bọc loginRequired
```

Quy ước khi viết thêm:
- Hàm xử lý và service là **hàm đồng bộ** (không `async`). Nhờ vậy `db.tx()` không bị yêu cầu khác chen vào.
- Ghi nhiều bảng thì bọc trong `db.tx(() => { ... })`; luôn truyền giá trị qua dấu `?`.
- Lỗi cần báo cho người dùng: `throw new BusinessError('...')`.

## 4. Đưa lên GitHub

`node_modules/` đã được bỏ qua; nhớ commit `package.json` và `package-lock.json`. Thành viên khác kéo code về chỉ cần `npm install`.

`RULES.md` yêu cầu cả nhóm đồng ý khi đổi công nghệ, nên hãy thống nhất trước khi gộp vào nhánh chính.

## 5. Trước khi chạy thật

Trong `.env`: `SHOW_DEV_LINKS=0`, `DEV_SIMULATOR=0`, `COOKIE_SECURE=1` (khi có HTTPS), điền các biến `SEPAY_*`; đổi mật khẩu các tài khoản mẫu.

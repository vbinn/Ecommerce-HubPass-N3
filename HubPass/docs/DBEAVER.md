# Quản lý cơ sở dữ liệu HubPass bằng DBeaver

DBeaver không phải backend. Vai trò từng phần:

| Phần | Công cụ | Việc làm |
|---|---|---|
| Giao diện | HTML, CSS, JavaScript | Khách và nhân viên thao tác |
| Backend | Node.js/Express (`backend-node/`) | Kiểm tra quyền, chống trùng lịch, tính tiền, nhận webhook |
| Cơ sở dữ liệu | SQLite (`instance/hubpass.db`) | Lưu dữ liệu |
| Quản lý CSDL | **DBeaver** | Xem bảng, vẽ ERD, chạy SQL, xuất dữ liệu |

## 1. Kết nối
1. Chạy `npm start` trong `backend-node/` một lần để tạo `instance/hubpass.db`.
2. DBeaver: **Database → New Database Connection → SQLite → Next**.
3. Ô **Path**: chọn `HubPass/instance/hubpass.db` bằng nút duyệt file. Gõ sai đường dẫn thì DBeaver có thể tạo một file rỗng.
4. Tab **Driver properties**: đặt `foreign_keys` = `true`. SQLite mặc định tắt kiểm tra khóa ngoại cho mỗi kết nối.
5. **Test Connection** (lần đầu đồng ý tải driver) → **Finish**.

## 2. Việc thường làm
- **Xem dữ liệu:** mở `Tables`, bấm đúp một bảng, chọn tab **Data**.
- **ERD cho báo cáo:** bấm đúp `Tables`, chọn tab **ER Diagram**, chuột phải để lưu thành ảnh. Bảng `payments` và `refunds` nối bằng cặp `ref_type` + `ref_id` nên không có đường nối tới đơn; xem thêm `docs/ERD.md`.
- **Chạy SQL:** mở `database/dbeaver_queries.sql`, chọn kết nối HubPass, đặt con trỏ vào một câu và bấm **Ctrl+Enter**.
- **Xuất dữ liệu:** chuột phải bảng → **Export Data** → CSV hoặc SQL.

## 3. Lưu ý khi sửa dữ liệu
- Sao lưu trước: Admin → Sao lưu CSDL. Khi server đang chạy, đừng chỉ chép file `.db` vì dữ liệu mới có thể còn trong file `-wal`.
- Để chế độ **Auto-commit**. Nếu dùng Manual, phải Commit hoặc Rollback ngay, nếu không web bị khóa ghi.
- **Nên sửa trong DBeaver:** phòng, đơn giá, thực đơn, voucher.
- **Không sửa tay:** `bookings`, `payments`, `refunds`, `access_codes`, `users.points`. Các bảng này phải đổi cùng nhau; hãy làm qua web để hệ thống tính đúng và ghi nhật ký.
- Thời gian lưu theo **UTC**: 02:00 trong bảng là 09:00 giờ Việt Nam.
- `password_hash` là mật khẩu đã băm. Muốn đổi mật khẩu thì dùng chức năng trên web.
- `npm run reset-db` (trong `backend-node/`) xóa toàn bộ dữ liệu và tạo lại dữ liệu mẫu. Tắt server và ngắt kết nối DBeaver trước khi chạy.

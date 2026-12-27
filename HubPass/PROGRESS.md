# PROGRESS – Tiến độ và lỗi

> Cho AI: đọc file này đầu mỗi phiên để biết đang ở đâu. Cuối phiên, **đề xuất nội dung cập nhật** cho người dùng dán vào. Chỉ ghi những gì đã chạy/kiểm thử thật; không ghi "xong" khi chưa kiểm tra.
>
> Cách dùng với nhóm: mỗi người cập nhật phần của mình qua Pull Request (hoặc theo dõi trên GitHub Projects), để mọi người thấy cùng một bản.

Cập nhật lần cuối: `[ngày]`

## Tổng quan nhóm
| Mốc | Trạng thái | Ghi chú |
|-----|-----------|---------|
| Tuần 1: Chốt nền tảng | ☐ | |
| Tuần 2: Module cốt lõi | ☐ | |
| Tuần 3: Tích hợp, MVP luồng chính | ☐ | |
| Tuần 4: Kiểm thử, demo | ☐ | |

## Tiến độ từng người
Trạng thái: `Chưa làm` / `Đang làm` / `Chờ review` / `Xong (đã test)` / `Bị kẹt`

### Trí
| Mã | Chức năng | Trạng thái | Ghi chú |
|----|-----------|-----------|---------|
| F07 | Quản lý phòng | Chưa làm | |
| F08 | Lịch trống | Chưa làm | |
| F09 | Đặt phòng + chống trùng | Chưa làm | |
| F10 | Tính chi phí | Chưa làm | |
| F11 | Lịch sử booking | Chưa làm | |
| F12 | Hủy đặt phòng | Chưa làm | |
| F31 | Gia hạn | Chưa làm | |

### Mẫn
| Mã | Chức năng | Trạng thái | Ghi chú |
|----|-----------|-----------|---------|
| F14 | Sinh mã | Chờ review | 27/12/2026 · [Issue #7](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/7) · [SA01–SA04](docs/TEST_CASES.md#f14) đạt 4/4 trên SQLite tạm. Đơn chưa trả hoặc trả thiếu không có mã. Đơn trả đủ có đúng một mã, gửi lại webhook không tạo thêm mã. |
| F15 | Mã QR xác thực | Chờ review | 27/12/2026 · [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · [SA05–SA10 và kiểm tra giao diện](docs/TEST_CASES.md#f15). QR trên vé chứa đúng mã của đơn. Codex chạy `npm test` tại `acc3b56`, đạt 34/34, gồm 6/6 ca F15. |
| F16 | Check-in | Chưa làm | |
| F17 | Check-out | Chưa làm | |
| F18 | Theo dõi thời gian | Chưa làm | |
| F33 | IoT (mô phỏng) | Chưa làm | |

### Quỳnh
| Mã | Chức năng | Trạng thái | Ghi chú |
|----|-----------|-----------|---------|
| F04 | Trang chủ | Chưa làm | |
| F05 | Danh sách/chi tiết phòng | Chưa làm | |
| F06 | Tìm kiếm, lọc | Chưa làm | |
| F19 | Bản đồ | Chưa làm | |
| F20 | Sơ đồ đến phòng | Chưa làm | |

### Duyên
| Mã | Chức năng | Trạng thái | Ghi chú |
|----|-----------|-----------|---------|
| F34 | UI/UX, Design System | Chưa làm | |
| F21 | Thẻ thành viên | Chưa làm | |
| F22 | Tích điểm | Chưa làm | |
| F23 | Xếp hạng | Chưa làm | |
| F24 | Voucher | Chưa làm | |

### Tùng
| Mã | Chức năng | Trạng thái | Ghi chú |
|----|-----------|-----------|---------|
| F01 | Đăng ký/đăng nhập | Chưa làm | |
| F02 | Thông tin cá nhân | Chưa làm | |
| F03 | Phân quyền | Chưa làm | |
| F13 | SePay + webhook | Chưa làm | |
| F32 | Thông báo | Chưa làm | |

### Bình
| Mã | Chức năng | Trạng thái | Ghi chú |
|----|-----------|-----------|---------|
| F25 | Quản lý combo | Chưa làm | |
| F26 | Mua combo | Chưa làm | |
| F27 | Sức chứa | Chưa làm | |
| F28 | Quản lý sử dụng combo | Chưa làm | |
| F29 | Admin Dashboard | Chưa làm | |
| F30 | Thống kê | Chưa làm | |
| — | Test tích hợp | Chưa làm | |

## Lỗi đang mở
| # | Module | Mô tả lỗi | Người xử lý | Trạng thái |
|---|--------|-----------|-------------|-----------|
| | | | | |

## Vướng mắc cần nhóm quyết định
- (ghi tại đây, kèm người cần hỏi)

## Change Log (bắt buộc theo GV: mọi thay đổi lớn sau khi chốt phạm vi)
| Ngày | Người | Thay đổi | Lý do | Tác động (module/tiến độ) |
|------|-------|----------|-------|---------------------------|
| | | | | |

## Bước tiếp theo của từng người
- Trí: 
- Mẫn: 
- Quỳnh: 
- Duyên: 
- Tùng: 
- Bình: 

## Bảng đóng góp từng thành viên (GV dùng để chấm điểm từng người; ghi chi tiết)
Thiếu hoặc sơ sài thì điểm tối đa của nhóm là 6. Mỗi người tự cập nhật theo tuần, dẫn chứng bằng Issue/PR/commit.

| Thành viên | Việc đã làm (cụ thể) | Issue / PR / commit | % đóng góp |
|-----------|----------------------|---------------------|-----------|
| Trí | | | |
| Cao Thị Kim Mẫn | F14 · Tạo Issue, xác định các tình huống kiểm thử, commit và push 4 test do Codex hỗ trợ viết và chạy. Logic cấp mã đã có sẵn. | [Issue #7](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/7) · SA01 `cfeb309`, SA02 `57c5784`, SA03 `62bdf3b`, SA04 `1890a39` | |
| Cao Thị Kim Mẫn | F15 · Xác định tình huống kiểm thử, yêu cầu giao diện và quản lý các commit trên nhánh cá nhân. Codex hỗ trợ viết test, chỉnh vé và kiểm thử. Bộ tạo QR đã có sẵn. | [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · [6 commit SA05–SA10](docs/TEST_CASES.md#f15) · Vé và sao chép `59c6534`, responsive `a377cf2`, hiệu lực và thu hồi `acc3b56` | |
| Quỳnh | | | |
| Duyên | | | |
| Tùng | | | |
| Bình | | | |

## Bảo mật và kiểm thử (theo từng người)
| Người | Test case đã viết | Đã chạy | Lỗi đã sửa | Bảo mật đã kiểm tra (SQLi/XSS/CSRF/IDOR…) |
|-------|------------------|---------|-----------|-------------------------------------------|
| Trí | | | | |
| Cao Thị Kim Mẫn | F14 · SA01–SA04 trong `backend-node/test/access.test.js` | Codex chạy `npm test` tại `1890a39`, đạt 28/28, gồm 4/4 test F14 | Không sửa code nghiệp vụ | |
| Cao Thị Kim Mẫn | F15 · SA05–SA10 trong `backend-node/test/access.test.js` | Codex chạy 6/6 đạt. Kiểm tra giao diện và mô phỏng JavaScript ghi riêng trong TEST_CASES.md. | Badge về trung tính khi offline, bỏ mã cũ khi phát hiện thu hồi | SA08 kiểm tra quyền xem đơn giữa hai tài khoản khách (IDOR) |
| Quỳnh | | | | |
| Duyên | | | | |
| Tùng | | | | |
| Bình | | | | |

## Việc đã hỏi/đang chờ GV
| Câu hỏi | Ngày hỏi | Trả lời |
|---------|----------|---------|
| Đề tài HubPass có được chấp thuận không | | |
| Shipping: giao đồ uống hay miễn/thay thế | | |
| Có baseline do GV cung cấp không | | |

## Chức năng bổ sung F40–F49 (vận hành thật)
| Mã | Chức năng | Người | Trạng thái | Ghi chú |
|----|-----------|-------|-----------|---------|
| F40 | Màn hình lễ tân | Mẫn + Trí | Chưa làm | |
| F41 | Bán F&B | Bình | Chưa làm | |
| F42 | Hủy/đổi lịch/hoàn tiền | Trí + Tùng | Chưa làm | |
| F43 | Audit log | Mẫn | Chưa làm | |
| F44 | Đối soát giao dịch | Tùng | Chưa làm | |
| F45 | Cấu hình hệ thống | Trí | Chưa làm | |
| F46 | Đặt theo ghế phòng 100 chỗ | Trí + Bình | Chưa làm | |
| F47 | Ca làm việc | Bình | Chưa làm | |
| F48 | Trang nội dung pháp lý/FAQ | Quỳnh | Chưa làm | |
| F49 | Xác minh email, đặt lại mật khẩu, tài khoản nhân viên | Tùng | Chưa làm | |

## Mã nguồn mẫu đã có sẵn (do AI tạo, chưa phải tiến độ của nhóm)
| Mã | Trạng thái mã nguồn | Kiểm thử tự động | Việc nhóm phải làm |
|---|---|---|---|
| F01–F03, F49 | Có | Có (một phần) | Đọc hiểu, chạy, chụp minh chứng bảo mật |
| F04–F06, F35, F36, F48 | Có | Có (một phần) | Duyệt giao diện, chỉnh theo Figma |
| F07–F12, F31, F42, F45, F46 | Có | Có (một phần) | Chốt giá/chính sách trong Cấu hình |
| F13, F44 | Có (SePay chưa thử thật) | Có (một phần) | **Thử với SePay thật** |
| F14–F18, F40, F43 | Có | Có (một phần) | Thử tay tại quầy |
| F19–F20 | Có (OSM + sơ đồ SVG) | Duyệt trang | Cập nhật toạ độ, sơ đồ đúng cơ sở thật |
| F21–F24 | Có | Chưa | Chốt ngưỡng hạng, mức giảm |
| F25–F28, F41, F47 | Có | Có (một phần) | Chốt giá combo, thực đơn |
| F29–F30, F32 | Có | Có (một phần) | Xác nhận số liệu dashboard |
| F33 | Chỉ mô phỏng | Có (một phần) | Chưa có phần cứng |
| F34 | Có (`app.css`) | — | Duyên đối chiếu Figma |
| F38 (Shipping) | Giao đồ tới phòng có phí và trạng thái | Có | **Hỏi GV có chấp nhận không** |

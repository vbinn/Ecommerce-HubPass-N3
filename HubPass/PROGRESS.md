# PROGRESS – Tiến độ và lỗi

> Cho AI: đọc file này đầu mỗi phiên để biết đang ở đâu. Cuối phiên, **đề xuất nội dung cập nhật** cho người dùng dán vào. Chỉ ghi những gì đã chạy/kiểm thử thật; không ghi "xong" khi chưa kiểm tra.
>
> Cách dùng với nhóm: mỗi người cập nhật phần của mình qua Pull Request (hoặc theo dõi trên GitHub Projects), để mọi người thấy cùng một bản.

Cập nhật lần cuối: `28/12/2026`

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
| F14 | Sinh mã | Chưa làm | |
| F15 | QR | Chưa làm | |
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
| F01 | Đăng ký/đăng nhập | Đã triển khai và kiểm thử | Đăng ký, đăng nhập, đăng xuất, quản lý phiên và khóa 5 phút sau 5 lần sai liên tiếp. |
| F02 | Thông tin cá nhân | Đã triển khai và kiểm thử | Cập nhật hồ sơ, đổi mật khẩu và gửi lại email xác minh. Đã kiểm tra `email_outbox`, chưa xác minh việc nhận email thực tế qua SMTP. |
| F03 | Phân quyền | Hoàn thành | Nghiệm thu độc lập **PASS** sau khi siết chặt kiểm tra đặt phòng và danh sách đơn. Xem [kết quả kiểm thử F03](docs/TEST_CASES.md#f03--kết-quả-kiểm-thử). |
| F13 | Tích hợp thanh toán SePay | Đã triển khai và kiểm thử | Chờ nghiệm thu độc lập. Xem [kết quả kiểm thử F13](docs/TEST_CASES.md#f13--kết-quả-kiểm-thử). |
| F32 | Thông báo và nhắc lịch | Đã triển khai và kiểm thử trên web | Đã kiểm tra trên Chrome. Chờ nghiệm thu độc lập. |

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
- **QA-03 (F03)** – Nhóm đã thống nhất gộp F&B vào Admin nhưng chưa triển khai. Hệ thống vẫn phân quyền riêng cho `FNB_STAFF` và `ADMIN`.

## Change Log (bắt buộc theo GV: mọi thay đổi lớn sau khi chốt phạm vi)
| Ngày | Người | Thay đổi | Lý do | Tác động (module/tiến độ) |
|------|-------|----------|-------|---------------------------|
| | | | | |

## Bước tiếp theo của từng người
- Trí: 
- Mẫn: 
- Quỳnh: 
- Duyên: 
- Tùng: Phối hợp nghiệm thu độc lập F13 và F32.
- Bình: 

## Bảng đóng góp từng thành viên (GV dùng để chấm điểm từng người; ghi chi tiết)
Thiếu hoặc sơ sài thì điểm tối đa của nhóm là 6. Mỗi người tự cập nhật theo tuần, dẫn chứng bằng Issue/PR/commit.

| Thành viên | Việc đã làm (cụ thể) | Issue / PR / commit | % đóng góp |
|-----------|----------------------|---------------------|-----------|
| Trí | | | |
| Mẫn | | | |
| Quỳnh | | | |
| Duyên | | | |
| Võ Thị Minh Tùng | F01 – Kiểm tra email, số điện thoại, quản lý phiên và khóa đăng nhập tạm thời | `feature/auth-payment` · `bc3aa32`, `783e891` | |
| Võ Thị Minh Tùng | F02 – Quản lý hồ sơ, đổi mật khẩu và ghi nhật ký thay đổi | `feature/auth-payment` · `0503e14` | |
| Võ Thị Minh Tùng | F03 – Phân quyền theo vai trò, đồng bộ giao diện và kiểm thử truy cập | `feature/auth-payment` · `bc9c9c3` | |
| Võ Thị Minh Tùng | F13 – VietQR động, VA, SePay Checkout Sandbox, xác minh giao dịch và hiển thị vé sau thanh toán | `feature/auth-payment` · `e2cf1af`, `a495c1d` | |
| Võ Thị Minh Tùng | F32 – Thông báo thanh toán, nhắc lịch và quản lý trạng thái đã đọc | `feature/auth-payment` · `fa72f2a` | |
| Bình | | | |

## Bảo mật và kiểm thử (theo từng người)
| Người | Test case đã viết | Đã chạy | Lỗi đã sửa | Bảo mật đã kiểm tra (SQLi/XSS/CSRF/IDOR…) |
|-------|------------------|---------|-----------|-------------------------------------------|
| Trí | | | | |
| Mẫn | | | | |
| Quỳnh | | | | |
| Duyên | | | | |
| Tùng | F03 – Quyền truy cập và phiên đăng nhập | Tự động và Chrome | Giới hạn thao tác online và xử lý hàng đợi F&B theo vai trò | GET, POST, CSRF, IDOR, khóa tài khoản |
| Tùng | F13 – Checkout, Webhook/IPN, trạng thái đơn và vé | Tự động và SePay Test Mode | Phân biệt tài khoản gốc và VA | Xác thực nguồn thông báo, quyền xem đơn, kiểm tra số tiền và chống ghi nhận trùng |
| Tùng | F32 – Thông báo và nhắc lịch | Tự động và Chrome | Tránh nhắc trùng hoặc nhắc đơn không đủ điều kiện | Chỉ chủ tài khoản được xem và đánh dấu đã đọc |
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

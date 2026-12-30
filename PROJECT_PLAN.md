# Project Plan — HubPass / Smart Study Hub

## 1. Thành viên và vai trò
Nhóm tự quản, không có nhóm trưởng chính thức.

| Thành viên | Module | Trách nhiệm | Nhánh | Review |
|---|---|---|---|---|
| Trí | Booking & Room | Đặt phòng, lịch trống, chống trùng | `feature/booking-management` | Tùng |
| Mẫn | Smart Access & IoT | QR, check-in/out | `feature/smart-access` | Bình |
| Quỳnh | Customer & Map | Giao diện khách, bản đồ, sơ đồ | `feature/customer-ui-map` | Duyên |
| Duyên | Membership, UI/UX | Điểm, voucher, Design System | `feature/membership-voucher` | Quỳnh |
| Tùng | Auth & Payment | Tài khoản, phân quyền, SePay, thông báo và nhắc lịch | `feature/auth-payment` | Trí |
| Bình | Combo & Dashboard | Combo, thống kê, kiểm thử tích hợp | `feature/combo-dashboard` | Mẫn |

## 2. Các giai đoạn
| Giai đoạn | Nội dung | Thời gian đề xuất | Kết quả |
|---|---|---|---|
| 1 | Khảo sát, xác định yêu cầu | Tuần 1 | REQUIREMENTS.md được nhóm duyệt |
| 2 | Thiết kế giao diện | Tuần 1 | 	Design System, layout và component dùng chung |
| 3 | Frontend | Tuần 2 | Giao diện các module |
| 4 | Backend, cơ sở dữ liệu | Tuần 2–3 | API và CSDL |
| 5 | Tích hợp, kiểm thử | Tuần 3–4 | Luồng chính chạy được, test đạt |
| 6 | Triển khai, hoàn thiện | Tuần 4 | Website online, báo cáo |

## 3. Công việc
Thời hạn để trống, nhóm điền theo hạn chính thức. Trạng thái do người phụ trách cập nhật.

| Mã | Công việc | Người phụ trách | Kết quả cần đạt | Thời hạn | Trạng thái |
|---|---|---|---|---|---|
| CV01 | Phân tích yêu cầu (issue #1) | Duyên | Tài liệu yêu cầu, sơ đồ | ___ | Chờ review |
| CV02 |	Design System và component dùng chung(F34) | Duyên |Theme, layout, component trong mã nguồn |   | Chưa xong |
| CV03 | Tài khoản, phân quyền (F01–F03) | Tùng | Xác thực, hồ sơ và phân quyền theo vai trò | ___ | Đã triển khai và kiểm thử |
| CV04 | Thanh toán, thông báo (F13, F32) | Tùng | SePay thử nghiệm, thông báo và nhắc lịch trên web | ___ | Đã triển khai và kiểm thử, chờ nghiệm thu độc lập |
| CV05 | Phòng, đặt phòng (F07–F12, F31) | Trí | Đặt phòng không trùng lịch | ___ | Chưa xong |
| CV06 | Giao diện khách, bản đồ (F04–F06, F19, F20) | Quỳnh | Trang chủ, danh sách, sơ đồ | ___ | Chưa xong |
| CV07 | Mã QR, check-in/out, IoT (F14–F18, F33) | Mẫn | Module ra vào, mô phỏng IoT | ___ | Chưa xong |
| CV08 | Thành viên, điểm, voucher (F21–F24) | Duyên | Trang thành viên, quản trị voucher | ___ | Đã kiểm thử |
| CV09 | Combo, Dashboard (F25–F30) | Bình | Module combo, thống kê | ___ | Chưa xong |
| CV10 | Kiểm thử tích hợp | Bình và cả nhóm | Test case, lỗi đã sửa | ___ | Chưa xong |
| CV11 | Triển khai, báo cáo | Cả nhóm | Website online, báo cáo | ___ | Chưa xong |

## 4. Rủi ro
| Rủi ro | Phương án xử lý |
|---|---|
| Chưa có tài khoản SePay hoặc máy chủ công khai | Đăng ký sớm; demo bằng chế độ giả lập |
| Module phụ thuộc nhau, ghép bị lỗi | Thống nhất CSDL, API từ đầu; ghép và test thường xuyên |
| Xung đột mã nguồn trên GitHub | Mỗi người một nhánh, Pull Request nhỏ, review chéo |
| Thành viên trễ tiến độ | Cập nhật issue hằng tuần, báo sớm để hỗ trợ |
| Không có thiết bị IoT | Mô phỏng bằng API |
| Lộ API Key hoặc mật khẩu | Dùng `.env`, không commit; đổi key nếu lộ |
| Phạm vi quá rộng so với thời gian | Làm xong P0 trước, rồi P1, P2 |

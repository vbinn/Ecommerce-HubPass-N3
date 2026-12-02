# HubPass – Smart Study Hub

> Đặt phòng dễ dàng – Check-in tự động – Tập trung học tập và làm việc.

## 1. Giới thiệu

HubPass là dự án website thương mại điện tử cung cấp dịch vụ đặt phòng học tập và làm việc trực tuyến theo mô hình tự phục vụ (Self-Service). Khách hàng có thể tìm kiếm phòng phù hợp, kiểm tra lịch trống, đặt phòng, thanh toán trực tuyến qua SePay và nhận mã xác thực hoặc QR Code để check-in/check-out.

Dự án hướng đến giải quyết các vấn đề như đặt phòng thủ công, trùng lịch, mất thời gian xác nhận thanh toán và phụ thuộc vào nhân viên trực quầy. HubPass giúp đơn giản hóa trải nghiệm khách hàng và hỗ trợ quản trị viên quản lý hoạt động của cơ sở tập trung trên website.

Bên cạnh dịch vụ thuê phòng theo giờ, dự án định hướng cung cấp combo nước uống kèm quyền sử dụng khu vực học tập chung, chương trình khách hàng thân thiết và tích hợp IoT để tự động hóa việc ra vào.

## 2. Khách hàng mục tiêu

- Sinh viên cần không gian học tập yên tĩnh, thuận tiện và có chi phí phù hợp.
- Nhóm học tập cần phòng riêng để thảo luận, làm bài tập và thực hiện dự án.
- Người đi làm và freelancer cần không gian làm việc linh hoạt.

## 3. Chức năng dự kiến

### Chức năng chính (P0)

- Đăng ký, đăng nhập, quản lý tài khoản và phân quyền.
- Xem danh sách, chi tiết, tìm kiếm và lọc phòng.
- Kiểm tra lịch trống, đặt phòng theo giờ, tính chi phí, hủy và theo dõi lịch sử đặt phòng.
- Thanh toán trực tuyến qua SePay và xác nhận giao dịch tự động.
- Sinh mã xác thực ngẫu nhiên và QR Code cho lượt đặt hợp lệ.
- Check-in/check-out và ghi nhận thời gian sử dụng.
- Admin Dashboard quản lý phòng, lịch đặt và trạng thái sử dụng.

### Chức năng mở rộng (P1/P2)

- Bản đồ chỉ đường đến cơ sở và sơ đồ hướng dẫn đến phòng đã đặt.
- Thẻ thành viên điện tử, tích điểm, xếp hạng và voucher khách hàng thân thiết.
- Combo nước uống kèm chỗ ngồi chung không giới hạn số giờ trong ngày hoạt động, tùy sức chứa.
- Gia hạn thời gian sử dụng phòng, thông báo và nhắc lịch.
- Thống kê doanh thu và công suất sử dụng phòng.
- Tích hợp QR Code với thiết bị IoT để mở cửa tự động (P2, phụ thuộc thiết bị và nguồn lực).


## 4. Công nghệ dự kiến

- **Front-end:** HTML5, CSS3, JavaScript.
- **Back-end:** PHP hoặc Node.js (chưa chốt).
- **Database:** MySQL (đề xuất).
- **Thanh toán:** SePay, VietQR, Webhook.
- **Xác thực và IoT:** QR Code, mã xác thực, ESP32 hoặc mô phỏng thiết bị.
- **Bản đồ:** Liên kết Google Maps và sơ đồ tầng dạng ảnh.
- **Công cụ:** Figma, Visual Studio Code, Git và GitHub.

## 5. Kế hoạch thực hiện

| Giai đoạn | Công việc chính |
| --- | --- |
| Tuần 1 | Khảo sát, phân tích yêu cầu, thiết kế giao diện và cơ sở dữ liệu |
| Tuần 2 | Phát triển các chức năng cốt lõi |
| Tuần 3 | Tích hợp hệ thống và phát triển chức năng mở rộng nếu đủ nguồn lực |
| Tuần 4 | Kiểm thử, sửa lỗi, hoàn thiện tài liệu và demo |

Kế hoạch 4 tuần là dự kiến và có thể điều chỉnh theo tiến độ thực tế.

## 6. Sản phẩm dự kiến sau khi hoàn thành

HubPass hướng đến một website hoạt động trên máy tính và điện thoại, có giao diện dành cho khách hàng và trang quản trị dành cho Admin.

Khách hàng có thể thực hiện trọn vẹn quy trình từ tìm phòng, đặt lịch, thanh toán, nhận mã xác thực đến check-in/check-out và xem lịch sử sử dụng dịch vụ. Hệ thống kiểm soát trùng lịch, xác nhận thanh toán hợp lệ và cập nhật trạng thái sử dụng phòng.

Quản trị viên có thể quản lý phòng, lịch đặt, thanh toán và theo dõi hoạt động của cơ sở trên một hệ thống tập trung. Các chức năng mở rộng như combo nước uống, ưu đãi thành viên và chỉ đường sẽ được bổ sung theo khả năng triển khai.

Sản phẩm bàn giao dự kiến gồm website chạy được, mã nguồn trên GitHub, cơ sở dữ liệu, tài liệu hướng dẫn và kết quả kiểm thử. Nếu chưa tích hợp thiết bị IoT thực tế, chức năng mở cửa chỉ được mô phỏng; check-in/check-out cập nhật trạng thái trên hệ thống.

## 7. Liên kết tài liệu

- [Danh sách yêu cầu](REQUIREMENTS.md)
- [Kế hoạch dự án](PROJECT_PLAN.md)
- [Phân tích website tham khảo](docs/competitor-analysis.md)
- [Quy trình nghiệp vụ](docs/business-process.md)


---

**HubPass - Check in to Focus.**


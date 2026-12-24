# Requirements — HubPass / Smart Study Hub

## 1. Mục tiêu dự án
**Mục tiêu kinh doanh:** xây dựng website đặt phòng học theo giờ và bán combo đồ uống kèm chỗ ngồi, thanh toán chuyển khoản tự xác nhận, giảm thao tác thủ công khi nhận khách.

**Giá trị cho khách hàng:** biết trước giá và giờ trống, đặt và trả tiền trực tuyến, vào cửa bằng mã QR, tích điểm và nhận ưu đãi.

## 2. Phạm vi
### Trong phạm vi
- Đăng ký, đăng nhập, phân quyền, hồ sơ.
- Xem, tìm kiếm, lọc phòng; bản đồ và sơ đồ phòng.
- Đặt phòng, chống trùng lịch, hủy, gia hạn.
- Thanh toán SePay; mã QR, check-in, check-out.
- Thành viên, điểm, voucher; combo; trang quản trị và thống kê.

### Ngoài phạm vi
Ứng dụng di động, đa ngôn ngữ, gửi email/SMS, hoàn tiền tự động, khóa cửa vật lý, camera quét QR, gói thành viên trả phí.

## 3. Người dùng
| Vai trò | Quyền hạn |
|---|---|
| Khách hàng | Quản lý hồ sơ; đặt, hủy, gia hạn đơn của mình; mua combo; check-in/out; xem điểm, voucher |
| Quản trị viên (Admin) | Quản lý phòng, combo, voucher; phát đồ uống; xử lý hoàn tiền; xem nhật ký và thống kê |

Người chưa đăng nhập (khách vãng lai) chỉ được xem, tìm kiếm, đăng ký và đăng nhập.

## 4. Yêu cầu chức năng
Ưu tiên: **P0** bắt buộc, **P1** mở rộng, **P2** nâng cao.

### 4.1. Tài khoản và thanh toán (Tùng)
| Mã | Tên chức năng | Mô tả | Người sử dụng | Ưu tiên | Tiêu chí nghiệm thu |
|---|---|---|---|---|---|
| F01 | Đăng ký, đăng nhập, đăng xuất | Tạo tài khoản bằng email và mật khẩu, đăng nhập, đăng xuất | Khách vãng lai, Khách hàng | P0 | Email trùng bị từ chối; sai mật khẩu 5 lần bị khóa 5 phút |
| F02 | Quản lý thông tin cá nhân | Xem, sửa hồ sơ, đổi mật khẩu | Khách hàng | P0 | Thông tin mới được lưu; đổi mật khẩu phải nhập đúng mật khẩu cũ |
| F03 | Phân quyền | Tách quyền Khách hàng và Admin | Khách hàng, Admin | P0 | Khách gọi chức năng quản trị bị từ chối |
| F13 | Thanh toán SePay | Hiện QR chuyển khoản, nhận thông báo giao dịch và xác nhận đơn | Khách hàng | P0 | Đúng mã đơn và số tiền mới xác nhận; một giao dịch chỉ tính một lần |
| F32 | Thông báo, nhắc lịch | Thông báo trên web về đặt chỗ, thanh toán, lịch sắp tới | Khách hàng | P1 | Có thông báo sau khi thanh toán; đơn sắp đến giờ được nhắc |

### 4.2. Giao diện khách hàng và bản đồ (Quỳnh)
| Mã | Tên chức năng | Mô tả | Người sử dụng | Ưu tiên | Tiêu chí nghiệm thu |
|---|---|---|---|---|---|
| F04 | Trang chủ | Giới thiệu dịch vụ, điều hướng | Khách vãng lai, Khách hàng | P0 | Đi được tới danh sách phòng và đặt phòng |
| F05 | Danh sách, chi tiết phòng | Hình ảnh, giá, sức chứa, tiện ích | Khách vãng lai, Khách hàng | P0 | Thông tin khớp dữ liệu Admin nhập |
| F06 | Tìm kiếm, lọc phòng | Theo ngày, giờ, số người, loại, giá, tên | Khách vãng lai, Khách hàng | P0 | Kết quả đúng điều kiện; không có thì báo rõ |
| F19 | Bản đồ đến cơ sở | Vị trí và liên kết chỉ đường | Khách vãng lai, Khách hàng | P1 | Mở đúng địa điểm |
| F20 | Sơ đồ đến phòng | Tầng, hành lang, vị trí phòng | Khách vãng lai, Khách hàng | P1 | Phòng đã chọn được đánh dấu |

### 4.3. Phòng và đặt phòng (Trí)
| Mã | Tên chức năng | Mô tả | Người sử dụng | Ưu tiên | Tiêu chí nghiệm thu |
|---|---|---|---|---|---|
| F07 | Quản lý phòng | Thêm, sửa, ẩn phòng; giá, sức chứa | Admin | P0 | Phòng đã ẩn không còn đặt được |
| F08 | Lịch phòng trống | Hiện khung giờ còn trống theo ngày | Khách vãng lai, Khách hàng | P0 | Giờ đã đặt không hiện là trống |
| F09 | Đặt phòng, chống trùng lịch | Tạo đơn theo phòng và khung giờ | Khách hàng | P0 | Hai khách không đặt được cùng phòng, cùng giờ |
| F10 | Tính chi phí | Tính theo số giờ, trừ voucher | Khách hàng | P0 | Số tiền đúng đơn giá và thời lượng |
| F11 | Lịch sử, trạng thái đơn | Xem các đơn và trạng thái | Khách hàng | P0 | Chỉ thấy đơn của mình |
| F12 | Hủy đặt phòng | Hủy trước giờ bắt đầu | Khách hàng | P0 | Đơn chuyển đã hủy, khung giờ trống lại |
| F31 | Gia hạn | Thêm giờ khi khung sau còn trống và đã trả thêm | Khách hàng | P1 | Không gia hạn được vào giờ đã có khách |

### 4.4. Ra vào thông minh (Mẫn)
| Mã | Tên chức năng | Mô tả | Người sử dụng | Ưu tiên | Tiêu chí nghiệm thu |
|---|---|---|---|---|---|
| F14 | Sinh mã xác thực | Mã ngẫu nhiên cho từng đơn đã thanh toán | Khách hàng | P0 | Mỗi đơn một mã; đơn chưa trả tiền không có mã |
| F15 | Mã QR | Hiện mã xác thực dạng QR | Khách hàng | P0 | QR chứa đúng mã của đơn |
| F16 | Check-in | Kiểm tra mã, thời gian, thanh toán | Khách hàng | P0 | Sai mã hoặc sai giờ bị từ chối; vào sớm tối đa 10 phút |
| F17 | Check-out | Kết thúc lượt sử dụng | Khách hàng | P0 | Đơn chuyển hoàn tất, mã hết hiệu lực |
| F18 | Theo dõi thời gian | Ghi giờ vào, ra và nhật ký | Khách hàng, Admin | P0 | Nhật ký có đủ giờ vào, giờ ra |
| F33 | Cửa IoT (mô phỏng) | Thiết bị gửi mã QR để mở cửa | Khách hàng | P2 | Mã hợp lệ nhận lệnh mở; mã sai bị từ chối |

### 4.5. Thành viên và ưu đãi (Duyên)
| Mã | Tên chức năng | Mô tả | Người sử dụng | Ưu tiên | Tiêu chí nghiệm thu |
|---|---|---|---|---|---|
| F21 | Thẻ thành viên | Thẻ điện tử có số thẻ và QR | Khách hàng | P1 | Hiện đúng tên, hạng, số thẻ |
| F22 | Tích điểm | 1 điểm cho mỗi 10.000đ khi hoàn tất | Khách hàng | P1 | Mỗi đơn chỉ cộng một lần |
| F23 | Xếp hạng | Member 0, Silver 50, Gold 100 điểm | Khách hàng | P1 | Đủ điểm thì đổi hạng |
| F24 | Voucher | Admin tạo, sửa, tắt; khách áp dụng | Khách hàng, Admin | P1 | Sai hạn, chưa đủ điều kiện hoặc đã dùng thì báo lỗi |
| F34 | UI/UX, Design System | Màu, chữ, nút, thẻ, form dùng chung | Khách vãng lai, Khách hàng, Admin | P0 | Các trang nhất quán, dùng được ở màn hình 390px |

### 4.6. Combo và quản trị (Bình)
| Mã | Tên chức năng | Mô tả | Người sử dụng | Ưu tiên | Tiêu chí nghiệm thu |
|---|---|---|---|---|---|
| F25 | Quản lý combo | Thêm, sửa, ẩn combo | Admin | P1 | Combo đã ẩn không mua được |
| F26 | Mua combo | Đồ uống kèm chỗ ngồi trong ngày | Khách hàng | P1 | Thanh toán xong nhận mã vào cửa |
| F27 | Kiểm soát sức chứa | Giới hạn số khách khu vực chung | Khách hàng | P1 | Vượt sức chứa thì không bán thêm |
| F28 | Quản lý sử dụng combo | Phát đồ uống, theo dõi lượt dùng | Admin | P1 | Mỗi combo chỉ phát một lần |
| F29 | Admin Dashboard | Tổng hợp phòng, đơn, khách, combo | Admin | P0 | Số liệu khớp dữ liệu; chỉ Admin xem |
| F30 | Thống kê | Doanh thu, công suất, giờ cao điểm | Admin | P1 | Doanh thu chỉ tính đơn đã thanh toán |

## 5. Yêu cầu phi chức năng
| Mã | Yêu cầu | Cách kiểm tra |
|---|---|---|
| NFR01 | Giao diện dùng được từ màn hình 390px, không cuộn ngang | Thử trên điện thoại |
| NFR02 | Dữ liệu đầu vào được kiểm tra ở máy chủ, lỗi có thông báo tiếng Việt | Nhập dữ liệu sai |
| NFR03 | Chức năng quản trị chỉ Admin dùng được | Đăng nhập tài khoản khách và thử |
| NFR04 | Mã nguồn tách front-end, back-end, CSDL; mỗi module một thư mục | Xem repository |
| NFR05 | Không đưa API Key, mật khẩu, file `.env` lên GitHub; mật khẩu người dùng được băm | Xem repository và CSDL |
| NFR06 | Không trùng lịch phòng, không ghi nhận thanh toán trùng | Kiểm thử tự động |
| NFR07 | Mục tiêu: API dưới 1 giây, trang tải dưới 3 giây | Đo sau khi triển khai |

## 6. Giới hạn và giả định
**Giới hạn**
- Thời gian: kế hoạch đề xuất 4 tuần, cần chỉnh theo hạn chính thức.
- Công nghệ (đề xuất): HTML, CSS, JavaScript; Node.js 22.13 trở lên; SQLite.
- Nguồn lực: 6 thành viên; chưa có thiết bị IoT thật.

**Giả định**
- Có một cơ sở.
- Nhóm có tài khoản SePay, ngân hàng và máy chủ công khai để nhận thông báo giao dịch.
- Combo dùng trong ngày hoạt động, giới hạn theo sức chứa.

## Tài liệu kèm theo
[Phân tích chi tiết: quy trình mua hàng, Use Case, Activity Diagram](https://docs.google.com/document/d/1hyAFJOPgYK_3fpVt1o4MUJWVOWD48vHsVVBgYfLZoGQ/edit?tab=t.lxivlvthnbnl))

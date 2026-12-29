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
| F14 | Sinh mã | Chờ review | 27/12/2026 · [Issue #7](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/7) · [SA01–SA04](docs/TEST_CASES.md#f14) đạt 4/4 trên SQLite tạm. Đơn chưa trả hoặc trả thiếu không có mã. Đơn trả đủ có đúng một mã, gửi lại webhook không tạo thêm mã. |
| F15 | Mã QR xác thực | Chờ review | 27/12/2026 · [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · [SA05–SA10 và kiểm tra giao diện](docs/TEST_CASES.md#f15). QR trên vé chứa đúng mã của đơn. Codex chạy `npm test` tại `acc3b56`, đạt 34/34, gồm 6/6 ca F15. |
| F16 | Check-in | Chờ review | 27/12/2026 · [Issue #9](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/9) · [SA11–SA22](docs/TEST_CASES.md#f16) đạt 12/12. Smart Access 22/22, toàn bộ 46/46. Chờ Bình review. Cơ chế khóa liên tiếp và cảnh báo chủ động còn mở. |
| F17 | Check-out | Chờ review | 28/12/2026 · [Issue #11](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/11) · [SA23–SA28](docs/TEST_CASES.md#f17) đạt 6/6, toàn bộ 52/52. Đơn hoàn tất, mã bị thu hồi. SA27 chỉ thử một tiến trình. Chờ thống nhất công thức phụ phí sau 10 phút. |
| F18 | Theo dõi thời gian | Chờ review | 28/12/2026 · [Issue #13](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/13) · [SA29–SA37](docs/TEST_CASES.md#f18) đạt 9/9. Giờ vào, ra khớp nhật ký đến giây. Đã kiểm tra phân quyền và thời lượng trên trang khách và lễ tân. Chờ Bình review. |
| F33 | IoT (mô phỏng) | Chưa làm | |

**Đối chiếu phần việc Cao Thị Kim Mẫn ngày 28/12/2026**

Theo PROJECT_PLAN.md và REQUIREMENTS.md §4.4, CV07 có 6 chức năng. **5/6 (83,3%)** có bằng chứng đáp ứng tiêu chí chính và đang chờ review. Tính thêm 2 nhiệm vụ trong TASKS.md, tỷ lệ là **5/8 (62,5%)**. Mỗi chức năng tính một lần, chưa tính điểm cho phần làm dở. Đây là tỷ lệ sẵn sàng review, không phản ánh số giờ, tỷ lệ đóng góp hay kết quả phê duyệt.

| Phạm vi | Ưu tiên | Bằng chứng và việc còn lại |
|---|---|---|
| F14–F18 | P0 | SA01–SA37 và hồi quy QR kiểm tra cấp mã, nội dung QR, vào phòng, trả phòng và nhật ký. Chờ review. F16 còn vướng khóa và cảnh báo Staff, F17 còn chờ chốt phụ phí. |
| F33 | P2 | Có API mô phỏng và SA22 kiểm tra mã cũ, mở đúng phòng và mở lại. Cần xác minh mã sai với thiết bị hợp lệ và nghiệm thu mô phỏng riêng. TASKS.md xếp sau P0, có thể cắt nếu thiếu thời gian. |
| F40 bổ sung | P0 | Đã thử một phần luồng lễ tân. Phối hợp Trí rà soát walk-in, no-show, cấp lại mã và thu hồi mã cũ ở màn hình quầy. |
| F43 bổ sung | P1 | Đã có tuyến /admin/audit. Cần đối chiếu sự kiện và quyền Admin riêng. Nhật ký ra vào F18 không thay thế audit log. |

F40 và F43 theo TASKS.md, ưu tiên theo PRD.md. Hai mã này không có tiêu chí riêng trong REQUIREMENTS.md. Các chức năng mẫu đã có trong mã nguồn không tự động được tính là phần đã nghiệm thu của Mẫn.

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
- F17 · Nhóm cần chốt đơn giá và cách tính số block 15 phút sau ân hạn 10 phút theo BUSINESS_RULES.md. Chưa thay đổi công thức.
- F16 · Mẫn và nhóm cần thống nhất cách đếm lỗi liên tiếp, đối tượng bị khóa khi mã không tồn tại và cảnh báo Staff. SA20 ghi nhận lượt quét trong lúc khóa có thể kéo dài khóa. Chưa thay đổi cơ chế này.
- (ghi tại đây, kèm người cần hỏi)

## Change Log (bắt buộc theo GV: mọi thay đổi lớn sau khi chốt phạm vi)
| Ngày | Người | Thay đổi | Lý do | Tác động (module/tiến độ) |
|------|-------|----------|-------|---------------------------|
| 28/12/2026 | Cao Thị Kim Mẫn | F15 · [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · `7ef6e85` | SA05 đôi khi đọc sai mặt nạ 7 | Sửa helper test và kiểm tra 8 mặt nạ. Không thay đổi bộ tạo QR. |
| 28/12/2026 | Cao Thị Kim Mẫn | F18 · [Issue #13](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/13) · `dcb57cc` | Phân biệt thời gian dùng thực tế với lịch đặt | Hai trang dùng chung timeline và thời lượng theo đồng hồ HubPass. Không thay đổi quyền hoặc dữ liệu lưu. |
| 27/12/2026 | Cao Thị Kim Mẫn | F16 · `9da1e84` giới hạn booking vào sớm tối đa 10 phút | SA13 từng cho vào sớm 10 phút 1 giây. REQUIREMENTS.md F16 và #9 chốt 10 phút, BUSINESS_RULES.md §5.1 vẫn ghi 15 phút. | Áp dụng khi cấp và đọc mã, check-in, IoT. Giữ cấu hình chung của combo, ân hạn đến trễ và thời gian sau kết thúc. |
| | | | | |

## Bước tiếp theo của từng người
- Trí: 
- Mẫn: Gửi F14–F18 cho Bình review, đối chiếu §5.1 với nhóm và ưu tiên F40 cùng Trí. Đã mô phỏng tự check-in qua IoT, chưa thấy luồng tự check-in riêng trên web khách hàng.
- Quỳnh: 
- Duyên: 
- Tùng: Phối hợp nghiệm thu độc lập F13 và F32.
- Bình: 

## Bảng đóng góp từng thành viên (GV dùng để chấm điểm từng người; ghi chi tiết)
Thiếu hoặc sơ sài thì điểm tối đa của nhóm là 6. Mỗi người tự cập nhật theo tuần, dẫn chứng bằng Issue/PR/commit.

| Thành viên | Việc đã làm (cụ thể) | Issue / PR / commit | % đóng góp |
|-----------|----------------------|---------------------|-----------|
| Cao Thị Kim Mẫn | F18 · Xác định yêu cầu đối chiếu thời gian, quyền và giao diện. F15 · Cung cấp công thức sửa và tám mẫu QR. Codex hỗ trợ triển khai và kiểm thử. | [Issue #13](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/13) · `259fc9d`, `dcb57cc`, `e97dc34` · [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · `7ef6e85` | Chưa đánh giá |
| Cao Thị Kim Mẫn | F17 · Xác định tình huống và phạm vi kiểm tra check-out, thu hồi mã, xử lý trùng và ân hạn. Codex hỗ trợ viết và chạy test trên nghiệp vụ có sẵn. | [Issue #11](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/11) · `6e66e1e`, `082bd03` | Chưa đánh giá |
| Cao Thị Kim Mẫn | F16 · Xác định tình huống kiểm thử, chốt giới hạn 10 phút, phê duyệt sửa lỗi và quản lý commit. Codex hỗ trợ viết test, sửa giới hạn, chạy kiểm thử và soạn tài liệu. | [Issue #9](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/9) · [Commit từng test](docs/TEST_CASES.md#f16) · SA22 chưa commit khi kiểm thử | Chưa đánh giá |
| Trí | | | |
| Cao Thị Kim Mẫn | F14 · Tạo Issue, xác định các tình huống kiểm thử, commit và push 4 test do Codex hỗ trợ viết và chạy. Logic cấp mã đã có sẵn. | [Issue #7](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/7) · SA01 `cfeb309`, SA02 `57c5784`, SA03 `62bdf3b`, SA04 `1890a39` | |
| Cao Thị Kim Mẫn | F15 · Xác định tình huống kiểm thử, yêu cầu giao diện và quản lý các commit trên nhánh cá nhân. Codex hỗ trợ viết test, chỉnh vé và kiểm thử. Bộ tạo QR đã có sẵn. | [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) · [6 commit SA05–SA10](docs/TEST_CASES.md#f15) · Vé và sao chép `59c6534`, responsive `a377cf2`, hiệu lực và thu hồi `acc3b56` | |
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
| Cao Thị Kim Mẫn | F18 · SA29–SA37 và hồi quy F15 | Codex chạy 62/62 tại `e97dc34` | Sửa giải mã mặt nạ 7 trong test | SA32 trả 404 khi xem đơn khách khác. SA33 trả 403 khi khách hoặc F&B vào trang quầy. |
| Cao Thị Kim Mẫn | F17 · SA23–SA28 | Codex chạy npm test tại `082bd03`, đạt 52/52 | Không sửa nghiệp vụ | SA24 từ chối dùng lại mã. SA27 kiểm tra hai phiên lễ tân gửi yêu cầu gần đồng thời. |
| Cao Thị Kim Mẫn | F16 · SA11–SA22 | Codex chạy 12/12 đạt trên SQLite tạm | SA13 từ thất bại sang đạt sau `9da1e84`. SA14 đạt cả trước và sau. | Kiểm tra mã sai, thu hồi, hết hạn, quét trùng và khóa tạm. |
| Trí | | | | |
| Cao Thị Kim Mẫn | F14 · SA01–SA04 trong `backend-node/test/access.test.js` | Codex chạy `npm test` tại `1890a39`, đạt 28/28, gồm 4/4 test F14 | Không sửa code nghiệp vụ | |
| Cao Thị Kim Mẫn | F15 · SA05–SA10 trong `backend-node/test/access.test.js` | Codex chạy 6/6 đạt. Kiểm tra giao diện và mô phỏng JavaScript ghi riêng trong TEST_CASES.md. | Badge về trung tính khi offline, bỏ mã cũ khi phát hiện thu hồi | SA08 kiểm tra quyền xem đơn giữa hai tài khoản khách (IDOR) |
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

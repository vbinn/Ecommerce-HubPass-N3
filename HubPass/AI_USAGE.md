# AI_USAGE – Nhật ký sử dụng AI

> Bắt buộc theo quy định đồ án (nằm trong Phụ lục). Ghi **ngay khi dùng**, ngắn gọn nhưng đủ để GV biết AI dùng ở đâu, mục đích gì, và phần sinh viên đã kiểm tra/chỉnh sửa. Không trình bày nội dung AI tạo ra như minh chứng thực tế nếu chưa kiểm chứng.

| Ngày | Người | Công cụ AI | Module / chức năng | Mục đích (phân tích, sinh code, debug, test, tài liệu…) | Prompt chính (tóm tắt) | Kết quả AI cho | Phần mình đã kiểm tra / sửa | Hiểu rõ chưa (Có/Chưa) |
|------|-------|-----------|--------------------|--------------------------------------------------------|------------------------|----------------|-----------------------------|------------------------|
| (ngày nhận mã) | (ghi tên người nhận) | Claude (Anthropic) | Toàn hệ thống HubPass | Sinh bộ khung mã nguồn Flask + SQLite, giao diện, 122 test tự động, tài liệu (README, docs/, các file md) | Yêu cầu tạo hệ thống hoàn chỉnh chạy localhost theo PRD + BUSINESS_RULES | Mã nguồn, test, tài liệu | **Cần ghi cụ thể**: phần đã đọc, đã chạy, đã sửa. AI đã tự chạy test trên Linux; nhóm chưa kiểm chứng trên máy mình | Chưa (mỗi người cập nhật sau khi đọc) |
| 23/12/2026 | (ghi tên) | Claude (Anthropic) | Gia hạn/hoàn tiền, voucher, tìm phòng, thanh toán, giao diện; file Figma | Rà soát, sửa lỗi, dựng Figma | Chỉnh sửa HubPass cho phù hợp, đưa giao diện vào Figma, xem code cần sửa gì | Xem `CHANGES.md`; 12 test hồi quy mới; file Figma | **Cần ghi cụ thể** phần nhóm đã đọc, chạy, sửa | Chưa |
| 24/12/2026 | (ghi tên) | Claude (Anthropic) | Toàn bộ backend | Chuyển backend từ Python/Flask sang Node.js, bỏ mã Python, cập nhật tài liệu | Điều chỉnh phần backend thành Node.js; tổng hợp lại file, xóa bớt Python | Thư mục `backend-node/`, 23 test | **Cần ghi cụ thể** phần nhóm đã đọc, chạy, sửa | Chưa |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F14 · [Issue #7](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/7) | Phân tích và thiết kế test | Đối chiếu F14, luồng thanh toán và cách cô lập SQLite | Đề xuất SA01–SA04 và file test riêng | Mẫn duyệt phương án và tạo Issue #7 | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F14 · SA01 · #7 | Viết và chạy test | Đặt phòng, chưa gửi webhook | Codex bổ sung SA01, chạy riêng Smart Access đạt 1/1 và toàn bộ đạt 25/25 | Mẫn commit `cfeb309` và push. Chưa xác nhận tự chạy. | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F14 · SA02 · #7 | Viết và chạy test | Chuyển thiếu 1 đồng | Codex bổ sung SA02, chạy riêng Smart Access đạt 2/2 và toàn bộ đạt 26/26 | Mẫn commit `57c5784` và push. Chưa xác nhận tự chạy. | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F14 · SA03 · #7 | Viết và chạy test | Chuyển đúng số tiền của đơn | Codex bổ sung SA03, chạy riêng Smart Access đạt 3/3 và toàn bộ đạt 27/27 | Mẫn commit `62bdf3b` và push. Chưa xác nhận tự chạy. | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F14 · SA04 · #7 | Viết và chạy test | Gửi hai lần cùng webhook thanh toán đủ, cùng ID | Codex bổ sung SA04, chạy riêng Smart Access đạt 4/4 và toàn bộ đạt 28/28 | Mẫn commit `1890a39` và push. Chưa xác nhận tự chạy. | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F14 · #7 | Kiểm tra và viết tài liệu | Kiểm tra lịch sử commit, chạy lại test và đối chiếu tiêu chí F14 | Codex xác minh 4 commit, chạy lại 28/28 đạt tại `1890a39` và cập nhật 4 tài liệu | Chờ Mẫn kiểm tra nội dung cập nhật | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · [Issue #8](https://github.com/vbinn/Ecommerce-HubPass-N3/issues/8) | Phân tích | Đối chiếu F15 và tìm cách đọc SVG | Đọc lại nội dung hai QR mẫu trong bộ nhớ, đề xuất SA05–SA10 | Mẫn xác nhận Issue #8 đã được tạo, giao cho Mẫn và duyệt SA05 | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Viết và chạy SA05 | Giải mã SVG trên vé đã thanh toán | Bổ sung test và chạy Smart Access 5/5, toàn bộ 29/29 | Mẫn giao tình huống kiểm thử, commit `6da0de3`. Chưa xác nhận tự chạy | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Viết và chạy SA06 | Mở vé chưa thanh toán | Bổ sung test và chạy Smart Access 6/6, toàn bộ 30/30 | Mẫn giao tình huống kiểm thử, commit `2bd2113`. Chưa xác nhận tự chạy | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Viết và chạy SA07 | Mở vé sau khi trả đủ | Bổ sung test và chạy Smart Access 7/7, toàn bộ 31/31 | Mẫn giao tình huống kiểm thử, commit `97f44ac`. Chưa xác nhận tự chạy | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Viết và chạy SA08 | Hai khách cùng truy cập một đơn | Bổ sung test và chạy Smart Access 8/8, toàn bộ 32/32 | Mẫn giao tình huống kiểm thử, commit `718ac5e`. Chưa xác nhận tự chạy | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Viết và chạy SA09 | So sánh trước và sau checkout | Bổ sung test và chạy Smart Access 9/9, toàn bộ 33/33 | Mẫn giao tình huống kiểm thử, commit `550a72c`. Chưa xác nhận tự chạy | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Viết và chạy SA10 | Đặt hai khung giờ riêng cho cùng một khách | Bổ sung test và chạy Smart Access 10/10, toàn bộ 34/34 | Mẫn giao tình huống kiểm thử, commit `96637b6`. Chưa xác nhận tự chạy | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Rà soát giao diện | Đối chiếu vé với DESIGN.md và NFR01 | Phân tích template và CSS, đề xuất bố cục và nhãn | Mẫn chọn cải tiến vé phòng | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Giao diện | Làm rõ mã chữ, thời hạn và hướng dẫn | Sửa vùng QR của vé phòng, chạy 34/34 đạt | Mẫn duyệt phạm vi, thay đổi nằm trong `59c6534` | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Sao chép | Chỉ sao chép 8 ký tự và hỗ trợ khi gặp lỗi | Viết JavaScript, mô phỏng Clipboard và kiểm tra hẹn giờ 2 giây | Mẫn xác nhận đã push, commit `59c6534` | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Responsive | Tối ưu bố cục 65/35 và một cột | Chỉnh CSS, đo vé mẫu bằng Edge ở 390, 820 và 1280 px | Mẫn xác định kích thước cần kiểm tra, commit `a377cf2` | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Hiệu lực | Dùng đồng hồ HubPass và hai mốc hiệu lực | Viết badge và mô phỏng các mốc biên, tua giờ, thu hồi mã | Mẫn xác định yêu cầu, commit `acc3b56` | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Rà soát badge | Kiểm tra mạng, timer và hiển thị | Mô phỏng chuyển tab, phát hiện độ trễ khi mất mạng và đo badge trên Edge | Mẫn yêu cầu xử lý ngay khi offline | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Mất kết nối và thu hồi | Đồng bộ lại và bỏ mã cũ | Sửa JavaScript, mô phỏng offline, online, lỗi, timeout, mất và đổi ID mã | Mẫn xác định cách xử lý, commit `acc3b56` | Chưa xác nhận |
| 27/12/2026 | Cao Thị Kim Mẫn | Codex | F15 · #8 | Tài liệu | Đối chiếu commit và chạy lại kiểm thử | Xác minh 9 commit, chạy 34/34 đạt tại `acc3b56`, cập nhật 4 tài liệu | Chờ Mẫn kiểm tra nội dung | Chưa xác nhận |
| | | | | | | | | |

## Quy tắc ghi
1. Mỗi lần dùng AI cho code, test, tài liệu, báo cáo đều ghi một dòng.
2. "Phần mình đã kiểm tra/sửa" phải cụ thể (đã chạy test nào, sửa chỗ nào), không ghi chung chung.
3. Cột "Hiểu rõ chưa" = Chưa thì không merge cho đến khi hiểu hoặc nhờ bạn cùng nhóm giải thích.
4. Cuối kỳ tổng hợp bảng này vào Phụ lục báo cáo.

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
| | | | | | | | | |

## Quy tắc ghi
1. Mỗi lần dùng AI cho code, test, tài liệu, báo cáo đều ghi một dòng.
2. "Phần mình đã kiểm tra/sửa" phải cụ thể (đã chạy test nào, sửa chỗ nào), không ghi chung chung.
3. Cột "Hiểu rõ chưa" = Chưa thì không merge cho đến khi hiểu hoặc nhờ bạn cùng nhóm giải thích.
4. Cuối kỳ tổng hợp bảng này vào Phụ lục báo cáo.

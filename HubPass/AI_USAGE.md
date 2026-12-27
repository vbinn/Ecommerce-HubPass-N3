# AI_USAGE – Nhật ký sử dụng AI

> Bắt buộc theo quy định đồ án (nằm trong Phụ lục). Ghi **ngay khi dùng**, ngắn gọn nhưng đủ để GV biết AI dùng ở đâu, mục đích gì, và phần sinh viên đã kiểm tra/chỉnh sửa. Không trình bày nội dung AI tạo ra như minh chứng thực tế nếu chưa kiểm chứng.

| Ngày | Người | Công cụ AI | Module / chức năng | Mục đích (phân tích, sinh code, debug, test, tài liệu…) | Prompt chính (tóm tắt) | Kết quả AI cho | Phần mình đã kiểm tra / sửa | Hiểu rõ chưa (Có/Chưa) |
|------|-------|-----------|--------------------|--------------------------------------------------------|------------------------|----------------|-----------------------------|------------------------|
| (ngày nhận mã) | (ghi tên người nhận) | Claude (Anthropic) | Toàn hệ thống HubPass | Sinh bộ khung mã nguồn Flask + SQLite, giao diện, 122 test tự động, tài liệu (README, docs/, các file md) | Yêu cầu tạo hệ thống hoàn chỉnh chạy localhost theo PRD + BUSINESS_RULES | Mã nguồn, test, tài liệu | **Cần ghi cụ thể**: phần đã đọc, đã chạy, đã sửa. AI đã tự chạy test trên Linux; nhóm chưa kiểm chứng trên máy mình | Chưa (mỗi người cập nhật sau khi đọc) |
| 23/12/2026 | (ghi tên) | Claude (Anthropic) | Gia hạn/hoàn tiền, voucher, tìm phòng, thanh toán, giao diện; file Figma | Rà soát, sửa lỗi, dựng Figma | Chỉnh sửa HubPass cho phù hợp, đưa giao diện vào Figma, xem code cần sửa gì | Xem `CHANGES.md`; 12 test hồi quy mới; file Figma | **Cần ghi cụ thể** phần nhóm đã đọc, chạy, sửa | Chưa |
| 24/12/2026 | (ghi tên) | Claude (Anthropic) | Toàn bộ backend | Chuyển backend từ Python/Flask sang Node.js, bỏ mã Python, cập nhật tài liệu | Điều chỉnh phần backend thành Node.js; tổng hợp lại file, xóa bớt Python | Thư mục `backend-node/`, 23 test | **Cần ghi cụ thể** phần nhóm đã đọc, chạy, sửa | Chưa |
| | | | | | | | | |

## Quy tắc ghi
1. Mỗi lần dùng AI cho code, test, tài liệu, báo cáo đều ghi một dòng.
2. "Phần mình đã kiểm tra/sửa" phải cụ thể (đã chạy test nào, sửa chỗ nào), không ghi chung chung.
3. Cột "Hiểu rõ chưa" = Chưa thì không merge cho đến khi hiểu hoặc nhờ bạn cùng nhóm giải thích.
4. Cuối kỳ tổng hợp bảng này vào Phụ lục báo cáo.

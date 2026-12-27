# RULES – Quy tắc làm việc (cho người và AI)

> Cho AI: đọc file này **mỗi phiên làm việc**, cùng với `PRD.md`, `BUSINESS_RULES.md`, `ARCHITECTURE.md`, `DESIGN.md`, `TASKS.md`, `PROGRESS.md`. Nếu yêu cầu của người dùng mâu thuẫn với file này, nhắc lại quy tắc rồi hỏi xác nhận trước khi làm.

## 1. AI PHẢI làm
1. Đọc đủ các file md (`PRD.md`, `BUSINESS_RULES.md`, `ARCHITECTURE.md`, `DESIGN.md`, `RULES.md`, `TASKS.md`, `PROGRESS.md`) trước khi viết code. Logic nghiệp vụ phải bám `BUSINESS_RULES.md`.
2. Chỉ làm đúng task đang được giao trong `TASKS.md`, từng bước nhỏ một.
3. Chỉ sửa file trong module của người dùng (xem `ARCHITECTURE.md`).
4. Giải thích ngắn gọn thay đổi và cách kiểm tra sau mỗi bước.
5. Khi xong một bước: nhắc người dùng cập nhật `TASKS.md` và `PROGRESS.md`.
6. Hỏi lại khi gặp mục `[CẦN CHỐT]` hoặc thông tin còn thiếu, không tự đoán.
7. Viết test cho phần mình viết, nhất là quy tắc nghiệp vụ trong `PRD.md`.
8. Báo cho người dùng những chỗ ảnh hưởng đến module khác để họ báo bạn liên quan.

## 2. AI TUYỆT ĐỐI KHÔNG
1. Đổi công nghệ, framework, cấu trúc thư mục, hoặc thêm thư viện lớn khi chưa được nhóm đồng ý.
2. Sửa module, bảng CSDL hoặc API của thành viên khác.
3. Đổi cấu trúc bảng dùng chung hoặc hợp đồng dữ liệu giữa module mà không báo.
4. Ghi API key, mật khẩu, token vào mã nguồn hoặc commit. Dùng `.env`.
5. Lưu mật khẩu thô, bỏ qua kiểm tra quyền, hoặc tắt xác minh webhook "cho nhanh".
6. Thêm chức năng ngoài `PRD.md`.
7. Tự dựng giao diện với màu, font, nút riêng, bỏ qua `DESIGN.md`.
8. Xóa hoặc ghi đè code đang chạy khi chưa nói rõ lý do.
9. Báo "đã xong" khi chưa chạy hoặc kiểm thử.
10. Đẩy trực tiếp lên `main`.

## 3. Git và GitHub
- Mỗi nhiệm vụ: tạo **Issue** → tạo **nhánh** → commit thường xuyên → **Pull Request** → review chéo → merge vào `main`.
- Không commit trực tiếp vào `main`. Không merge PR của chính mình.
- Nhánh và người review chính:

| Thành viên | Nhánh | Review chính |
|-----------|-------|--------------|
| Trí | `feature/booking-management` | Tùng |
| Mẫn | `feature/smart-access` | Bình |
| Quỳnh | `feature/customer-ui-map` | Duyên |
| Duyên | `feature/membership-voucher` | Quỳnh |
| Tùng | `feature/auth-sepay` | Trí |
| Bình | `feature/combo-dashboard` | Mẫn |

- Trước khi bắt đầu làm: `git pull` từ `main`. Trước khi tạo PR: cập nhật lại từ `main`, chạy thử, xử lý xung đột.
- Commit message ngắn, rõ, dạng: `feat(booking): thêm kiểm tra chồng lấn thời gian`, `fix(payment): chống ghi nhận trùng giao dịch`. Tiền tố: `feat`, `fix`, `docs`, `test`, `refactor`.
- Một PR chỉ làm một việc, kèm mô tả cách kiểm tra.

## 4. Quy tắc viết code
- Đặt tên biến/hàm rõ nghĩa, nhất quán một ngôn ngữ trong code `[CẦN CHỐT: tiếng Anh]`.
- Mỗi file một trách nhiệm; không để hàm quá dài.
- Kiểm tra dữ liệu đầu vào ở backend, không tin giao diện.
- Xử lý lỗi và trả thông báo rõ ràng theo quy ước API.
- Không để lại code thử nghiệm, `console.log`, hoặc dữ liệu thật trong commit.
- Dữ liệu mẫu để trong `database/` (seed), dùng chung cho cả nhóm.

## 5. Làm việc nhóm
- Họp ngắn đều đặn `[CẦN CHỐT: 2 lần/tuần]`; cập nhật tiến độ trên GitHub Projects hoặc `PROGRESS.md`.
- Báo sớm khi bị kẹt hoặc trễ hạn, nhất là khi ảnh hưởng module khác.
- Thay đổi phạm vi, công nghệ, kiến trúc, CSDL chung: cả nhóm đồng ý rồi mới sửa file md.
- Sửa các file md gốc bằng Pull Request, không sửa riêng trên máy rồi để lệch với nhau.

## 6. Dùng AI
- Mỗi người ghi lại việc dùng AI vào `AI_USAGE.md` (công cụ, mục đích, prompt chính, kết quả, phần đã tự kiểm tra/sửa).
- Phải hiểu và tự chạy thử code AI viết trước khi commit.

---

## 7. Quy định đồ án của GV mà cả nhóm và AI phải tuân thủ

Chi tiết xem `PRD.md` mục 9–11. Tóm tắt các điều dễ vi phạm:

1. **Hiểu và giải thích được code.** Bất kỳ ai cũng có thể bị gọi trình bày và bị yêu cầu sửa code tại chỗ. AI phải giải thích code mình viết bằng lời dễ hiểu, và người dùng phải đọc hiểu trước khi commit. Ưu tiên code đơn giản, dễ giải thích hơn code "thông minh".
2. **Không copy bài của nhau/nguồn khác.** Copy paste hoặc giống người khác là 0 điểm. Dùng nguồn ngoài phải ghi URL, tác giả, license vào `Source inventory`.
3. **Lịch sử commit hợp lý.** Commit nhỏ, thường xuyên theo tiến độ. Không đẩy cả dự án lên một lần vào cuối kỳ.
4. **Ghi nhật ký AI** vào `AI_USAGE.md` ngay khi dùng: AI dùng ở đâu, mục đích gì, phần đã kiểm tra/chỉnh sửa. AI không được thay thế việc hiểu hệ thống và không được che giấu đóng góp thực tế.
5. **Không trình bày nội dung AI tạo ra như minh chứng thật** nếu chưa kiểm chứng (ví dụ kết quả test, số liệu, ảnh chụp). Chỉ ghi kết quả đã tự chạy.
6. **Ảnh chụp màn hình** phải thấy ngày/giờ hoặc gắn với commit/log.
7. **Không dùng dữ liệu cá nhân hoặc tài khoản thật.** Dữ liệu mẫu phải ghi rõ nguồn và cách tạo.
8. **Mọi thay đổi lớn sau khi đã chốt phạm vi** phải ghi vào Change Log trong `PROGRESS.md` kèm tác động.
9. **Link GitHub, Drive, website phải còn truy cập đến khi có điểm chính thức.**
10. **Chuẩn bị demo ổn định:** chương trình phải mở và chạy được trong 1 phút. Luôn có tài khoản demo và dữ liệu mẫu sẵn.
11. **Báo cáo:** Word, tên `NhomXYZ`, trích dẫn đúng chuẩn, đạo văn dưới 20%. Viết bằng lời của mình, không dán nguyên văn từ AI hay nguồn khác.
12. **Sau khi merge chức năng, mỗi người phải đọc/giải thích được các luồng chính của module liên quan** (xem mục "Chia sẻ hiểu biết" trong `TASKS.md`).

## 8. Quy tắc nghiệp vụ không được vi phạm (tóm tắt `BUSINESS_RULES.md`)
1. Không bao giờ tạo đường đặt online mà **chưa thanh toán** vẫn được cấp mã/QR.
2. Không hard-code giờ mở cửa, giá, thời hạn giữ chỗ, chính sách hủy: dùng cấu hình.
3. Mọi thao tác tiền/trạng thái (hủy, hoàn, đối soát, đổi giá, thu hồi mã) phải ghi `audit_logs`.
4. Kiểm tra quyền theo vai trò ở backend; khách không xem được dữ liệu của khách khác.
5. Thanh toán phải idempotent: cùng một giao dịch gửi nhiều lần chỉ ghi nhận một lần.
6. Không tự đổi trạng thái booking ngoài sơ đồ trạng thái đã định nghĩa.

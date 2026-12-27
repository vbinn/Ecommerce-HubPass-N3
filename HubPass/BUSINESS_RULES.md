# BUSINESS_RULES – Quy tắc vận hành HubPass

> Cho AI: đây là nguồn sự thật về **nghiệp vụ vận hành**. Mọi logic đặt phòng, thanh toán, hủy/hoàn, check-in, F&B phải bám file này. Giá trị ghi "mặc định" là **đề xuất ban đầu, lưu thành tham số cấu hình** (Admin sửa được, không hard-code trong code). Mục `[CẦN CHỐT]` thì hỏi người dùng, không tự đoán.

## 0. Nguyên tắc cốt lõi
1. **Đặt qua hệ thống = thanh toán trước 100%.** Không có "đặt giữ chỗ rồi trả sau" trên website.
2. **Không bao giờ để hai khách cùng giữ một phòng/ghế trong khoảng chồng lấn**, kể cả khi một bên chưa thanh toán xong (đang giữ chỗ).
3. **Mọi thay đổi tiền và trạng thái đều có dấu vết** (ai, lúc nào, từ gì sang gì, lý do).
4. **Tiền chỉ ghi nhận khi khớp đủ**: đúng số tiền, đúng mã đơn, đúng thời hạn, chưa xử lý trước đó.
5. **Cấu hình được thay vì hard-code**: giờ mở cửa, giá, thời hạn giữ chỗ, chính sách hủy.

## 1. Cơ sở và tài nguyên
Một cơ sở duy nhất. Giờ mở cửa mặc định: `07:00–22:00` mỗi ngày `[CẦN CHỐT]`. Admin có thể đặt **ngày đóng cửa/giờ đặc biệt** (lễ, bảo trì), hệ thống chặn đặt trong các khoảng này.

### 1.1 Danh mục phòng (20 không gian)
| Loại | Số lượng | Sức chứa | Cách đặt |
|------|----------|----------|----------|
| Phòng rất lớn (khu học chung) | 1 | 100 chỗ | **Theo ghế (SEAT)**, hoặc thuê nguyên phòng |
| Phòng họp lớn | 1 | 30 | Nguyên phòng (EXCLUSIVE) |
| Phòng họp trung | 1 | 20 | Nguyên phòng |
| Phòng 10 người | 2 | 10 | Nguyên phòng |
| Phòng 6 người | 3 | 6 | Nguyên phòng |
| Phòng 2 người | 4 | 2 | Nguyên phòng |
| Phòng 1 người | 8 | 1 | Nguyên phòng |

- **EXCLUSIVE:** đặt cả phòng; số người nhập ≤ sức chứa.
- **SEAT (chỉ phòng 100 chỗ):** đặt N ghế trong khung giờ; hệ thống trừ vào "sổ sức chứa" của phòng.
- Gợi ý cho khách: nhập số người → hệ thống đề xuất **phòng nhỏ nhất đủ chỗ** còn trống.
- Mỗi phòng có trạng thái: `ACTIVE`, `MAINTENANCE`, `HIDDEN`.

### 1.2 Phòng 100 chỗ dùng chung với combo (quan trọng, cần nhóm xác nhận)
Phòng 100 chỗ là **khu vực chung** của combo (đồ uống + chỗ ngồi trong ngày) *(đề xuất)*. Để không bán lố chỗ, chỉ dùng **một sổ sức chứa**:
- Chia hạn mức theo ngày, mặc định **60% (60 chỗ) cho đặt theo giờ**, **40% (40 chỗ) cho combo/khách vãng lai**; Admin chỉnh được.
- **Combo** (cả ngày hoặc theo số giờ, xem 7.3) **bán có giới hạn số lượng/ngày bằng hạn mức combo**, nên người mua luôn có chỗ. Check-in/out ghi nhận số người đang ngồi thực tế.
- **Chọn ghế trên sơ đồ:** 100 ghế gồm 20 ghế bar cạnh cửa kính (W1–W20), 4 bàn dài 10 chỗ (L1–L4) và 10 bàn cafe 4 chỗ (T1–T10, khu Combo / Vãng lai). Đặt theo giờ chọn một hoặc nhiều ghế, giữ trong khung giờ đó; combo chọn một ghế, giữ cả ngày. Mọi ghế đều chọn được, hạn mức 60/40 chỉ giới hạn số lượng. Không chọn thì hệ thống tự xếp ghế liền nhau: combo ưu tiên bàn cafe, đặt theo giờ ưu tiên bàn dài rồi bàn bar. Gia hạn phải ngồi tiếp ghế cũ; đổi lịch giữ ghế cũ nếu còn trống, nếu không thì xếp ghế khác và báo khách.
- **Thuê nguyên phòng 100 chỗ** (sự kiện) chặn toàn bộ ghế và combo trong khung giờ đó; phải đặt trước tối thiểu 24 giờ và thanh toán trước.

## 2. Thời gian và giá
| Tham số | Mặc định |
|---------|----------|
| Bước thời gian (slot) | 30 phút |
| Thời lượng tối thiểu / tối đa mỗi booking | 1 giờ / 8 giờ |
| Đặt trước tối đa | 30 ngày |
| Đặt sát giờ nhất (online) | trước giờ bắt đầu 30 phút |
| Đệm dọn phòng giữa hai booking | 10 phút (phòng riêng) |
| Múi giờ hiển thị | Asia/Ho_Chi_Minh (lưu UTC) |

**Công thức giá:** `đơn giá/giờ của loại phòng × số giờ (làm tròn theo slot) × hệ số thời điểm` → trừ ưu đãi hạng thành viên → trừ voucher → cộng F&B/combo → làm tròn đến 1.000đ.
- Hệ số thời điểm (giờ cao điểm, cuối tuần, lễ) là cấu hình. Đơn giá từng loại phòng `[CẦN CHỐT]`.
- **Chỉ 1 voucher mỗi đơn**, voucher không cộng dồn. Voucher tính trên phần dịch vụ theo điều kiện của voucher.
- Giá được **chốt tại thời điểm tạo đơn** và lưu vào đơn; đổi giá sau đó không ảnh hưởng đơn cũ.

## 3. Vòng đời đặt phòng

### 3.1 Trạng thái booking
```
PENDING_PAYMENT ──(thanh toán khớp)──> CONFIRMED ──(check-in)──> IN_USE ──(check-out)──> COMPLETED
      │                                    │  │                       
      │(hết hạn giữ chỗ)                   │  └──(quá giờ bắt đầu + ân hạn, không check-in)──> NO_SHOW
      v                                    │
   EXPIRED                                 ├──(khách hủy)──> CANCELLED_BY_CUSTOMER
                                           └──(cơ sở hủy/sự cố)──> CANCELLED_BY_FACILITY
```
Trạng thái **thanh toán** tách riêng: `UNPAID`, `PAID`, `UNDERPAID`, `OVERPAID`, `REFUND_DUE`, `REFUNDED`.

### 3.2 Giữ chỗ và thanh toán trước
1. Khách chọn phòng/khung giờ → hệ thống tạo đơn `PENDING_PAYMENT` và **giữ chỗ 10 phút** (`expires_at`). Kiểm tra chồng lấn phải tính cả các đơn đang giữ chỗ chưa hết hạn.
2. Hiện mã QR SePay kèm **nội dung chuyển khoản = mã đơn**. Đếm ngược thời gian giữ chỗ trên màn hình.
3. Webhook khớp → `CONFIRMED`/`PAID`, cấp mã và QR, gửi xác nhận.
4. Hết 10 phút chưa thanh toán → `EXPIRED`, nhả phòng tự động (tác vụ định kỳ).
5. Chống lạm dụng giữ chỗ: mỗi khách tối đa **2 đơn `PENDING_PAYMENT` cùng lúc**.

### 3.3 Khách vãng lai (walk-in) do Staff tạo
- Lễ tân tạo booking tại quầy (tên + số điện thoại, không bắt buộc tài khoản), **thu tiền ngay** (tiền mặt hoặc QR) rồi mới cấp mã. Vẫn tạo bản ghi thanh toán với phương thức `CASH` hoặc `QR`.
- Đơn do Staff tạo được gắn người tạo và ca làm việc để đối soát.

### 3.4 Thanh toán lệch hoặc bất thường
| Tình huống | Xử lý |
|-----------|-------|
| Đúng tiền, đúng mã, còn hạn giữ chỗ | `PAID`, xác nhận |
| **Thiếu tiền** | Giữ `UNDERPAID`, thông báo khách chuyển bù đến hết hạn giữ chỗ; hết hạn thì `EXPIRED` + chuyển vào danh sách cần hoàn |
| **Thừa tiền** | Xác nhận đơn, ghi `OVERPAID`, phần thừa vào danh sách cần hoàn |
| **Sai nội dung/không tìm thấy đơn** | Vào hàng **"giao dịch chưa khớp"**, Admin đối soát thủ công |
| **Chuyển sau khi đơn đã `EXPIRED`** | Nếu phòng còn trống: Staff/Admin có thể khôi phục đơn; nếu không: hoàn tiền |
| **Webhook gửi lặp** | Bỏ qua theo mã giao dịch (idempotent), không cộng/ghi hai lần |
| **Webhook giả mạo hoặc không xác minh được** | Từ chối, ghi log cảnh báo |

## 4. Hủy, đổi lịch và hoàn tiền

### 4.1 Chính sách hủy do khách *(mặc định, Admin cấu hình)*
| Thời điểm hủy (so với giờ bắt đầu) | Hoàn lại |
|------------------------------------|----------|
| Từ 24 giờ trở lên | 100% |
| Từ 2 giờ đến dưới 24 giờ | 50% |
| Dưới 2 giờ hoặc không đến (no-show) | 0% |

- Hoàn tiền tính trên **số tiền thực trả** (sau giảm giá). Phần F&B/combo đã dùng không hoàn.
- Voucher đã dùng **không hoàn lại** khi khách hủy; **hoàn lại** nếu do cơ sở hủy.
- Hoàn tiền: hệ thống tạo yêu cầu `REFUND_DUE`; **Admin chuyển khoản thủ công** rồi đánh dấu `REFUNDED` kèm mã giao dịch và ghi log. *(Nhóm có thể nâng cấp tự động sau nếu cổng thanh toán hỗ trợ.)*
- Điểm thưởng đã cộng của đơn bị hủy sẽ bị trừ lại.

### 4.2 Đổi lịch (thay cho hủy)
Khách được **đổi lịch 1 lần miễn phí** nếu yêu cầu trước giờ bắt đầu ít nhất 12 giờ và còn chỗ ở khung giờ mới có giá tương đương; chênh lệch giá thanh toán thêm hoặc hoàn lại.

### 4.3 Cơ sở hủy hoặc sự cố (phòng hỏng, bảo trì, mất điện)
1. Admin/Staff chuyển phòng sang `MAINTENANCE`, hệ thống **liệt kê các booking bị ảnh hưởng**.
2. Ưu tiên **đổi sang phòng tương đương hoặc lớn hơn, miễn phí**.
3. Nếu không đổi được hoặc khách không đồng ý: **hoàn 100%** (kể cả voucher) + tặng **voucher đền bù** (giá trị `[CẦN CHỐT]`).
4. Thông báo cho khách ngay qua email/thông báo trong hệ thống.

## 5. Check-in, sử dụng, check-out

### 5.1 Mã và QR
- Sinh mã sau khi `PAID`. Hiệu lực: **từ 15 phút trước giờ bắt đầu đến 15 phút sau giờ kết thúc**.
- Mã gắn với một booking; **cấp lại** do Staff (xác minh bằng tên + số điện thoại đã đăng ký), mã cũ bị thu hồi ngay.
- Mỗi lượt quét ghi nhật ký (thời điểm, kết quả, thiết bị/nhân viên). Quét sai nhiều lần liên tiếp thì tạm khóa và báo Staff.

### 5.2 Điều kiện check-in hợp lệ
Booking `CONFIRMED` + đã thanh toán + trong cửa sổ hiệu lực + phòng không `MAINTENANCE`. Thiếu bất kỳ điều kiện nào thì từ chối, hiện lý do rõ cho Staff.

### 5.3 Đến trễ và no-show
- **Ân hạn 15 phút** sau giờ bắt đầu. Quá ân hạn không check-in: Staff có thể đánh dấu `NO_SHOW`, **không hoàn tiền**, phòng được mở bán lại cho khách vãng lai.
- Đến trễ **không được bù giờ**; thời gian vẫn kết thúc đúng giờ đã đặt.
- Khách có `NO_SHOW` từ 3 lần trong 30 ngày: hệ thống cảnh báo và Admin có thể hạn chế đặt trước (cần quyết định thủ công, không tự khóa tài khoản).

### 5.4 Đúng giờ, quá giờ và gia hạn
- Nhắc khách **10 phút trước giờ kết thúc** (thông báo trong web và email).
- **Gia hạn online** khi không có booking kế tiếp (tính cả đệm 10 phút), thanh toán trước phần gia hạn.
- **Quá giờ không gia hạn:** ân hạn 10 phút miễn phí; sau đó tính phụ phí theo block 15 phút với đơn giá `[CẦN CHỐT: gợi ý 1.5 × đơn giá giờ / 4]`, Staff thu khi check-out. Nếu có booking kế tiếp, Staff yêu cầu khách rời phòng đúng giờ.

### 5.5 Check-out
Khách quét lại QR hoặc Staff ghi nhận. Hệ thống ghi thời gian thực tế, tính phụ phí (nếu có), chuyển `COMPLETED` và **cộng điểm** theo số tiền thực trả của dịch vụ.

## 6. Thành viên, điểm và voucher
- Hạng: **Member, Silver, Gold**. Ngưỡng và ưu đãi `[CẦN CHỐT]` (ví dụ tính theo tổng chi tiêu tích lũy).
- **Điểm chỉ cộng khi `COMPLETED`**; không cộng cho phần hoàn lại; hủy sau khi đã cộng thì trừ điểm.
- Điểm đổi sang voucher (tỷ lệ `[CẦN CHỐT]`); điểm có hạn dùng `[CẦN CHỐT: gợi ý 12 tháng]`.
- **Kiểm tra voucher đủ 6 điều kiện:** tồn tại, còn hiệu lực, đủ điều kiện đơn, mức giảm, còn số lần dùng, đúng đối tượng (hạng/khách mới…). Mỗi lần kiểm tra ghi `voucher_usages` chỉ khi đơn thanh toán thành công; đơn hết hạn/hủy thì trả lại lượt dùng.

## 7. Dịch vụ F&B (đồ ăn, đồ uống) và combo

### 7.1 Menu và đơn F&B
- Admin/F&B Staff quản lý món: tên, giá, nhóm, trạng thái `CÒN HÀNG`/`HẾT HÀNG`/`ẨN`; tồn kho cơ bản (món hết thì tự ẩn).
- **Đơn F&B** có thể gắn vào một phiên sử dụng (phòng/chỗ ngồi) để giao tận nơi, hoặc bán tại quầy.
- Trạng thái đơn: `NEW → PREPARING → SERVED` hoặc `CANCELLED`. Với đơn giao tới phòng/chỗ ngồi, hệ thống lưu **vị trí giao** và **phí phục vụ** (nếu có) *(đáp ứng yêu cầu Shipping của GV, cần GV xác nhận)*.

### 7.2 Quy tắc thanh toán F&B
| Cách tạo đơn | Khi nào trả |
|-------------|-------------|
| Khách tự đặt qua hệ thống | **Trả trước** (SePay) |
| Staff tạo tại quầy | Trả **ngay khi nhận hàng** (tiền mặt hoặc QR); ghi bản ghi thanh toán đầy đủ |
- Không cho ghi nợ.
- Hủy đơn F&B: chỉ khi trạng thái `NEW`; đã `PREPARING` thì không hoàn.

### 7.3 Combo (đồ uống + chỗ ngồi khu chung)
Có combo theo giờ (3 giờ, 5 giờ, tính từ lúc check-in) và combo cả ngày; ngồi càng lâu, mức giảm so với mua lẻ càng cao. Số giờ, số ly nước, giá bán và giá mua lẻ do Admin chỉnh; đơn đã mua giữ số giờ và số ly lúc mua. Combo theo giờ vẫn chiếm một suất hạn mức của cả ngày, không bán khi hôm đó không còn đủ giờ. Hết giờ thì màn hình lễ tân báo "Quá giờ", chưa tự tính phụ phí `[CẦN CHỐT]`.

Quy tắc ở mục 1.2. Combo có hiệu lực trong ngày đã mua, **dùng một lần mỗi ngày**, không hoàn tiền sau khi đã check-in; chưa check-in và hết ngày thì hết hạn, không hoàn tiền `[CẦN CHỐT]`.

## 8. Vai trò và phân quyền
| Vai trò | Mô tả |
|---------|-------|
| `CUSTOMER` | Khách có tài khoản |
| `RECEPTION` | Lễ tân: tạo booking walk-in, check-in/out, đánh dấu no-show, cấp lại mã, hỗ trợ khách |
| `FNB_STAFF` | Nhân viên đồ ăn/nước: nhận và xử lý đơn F&B, bán tại quầy |
| `ADMIN` | Chủ/quản lý: toàn quyền cấu hình, giá, voucher, hoàn tiền, báo cáo, quản lý nhân viên |

| Chức năng | CUSTOMER | RECEPTION | FNB_STAFF | ADMIN |
|-----------|:---:|:---:|:---:|:---:|
| Đặt phòng/ mua combo online | ✔ | | | ✔ |
| Tạo booking walk-in | | ✔ | | ✔ |
| Check-in/out, no-show, cấp lại mã | | ✔ | | ✔ |
| Đơn F&B tại quầy | | ✔ | ✔ | ✔ |
| Xử lý hàng đợi F&B | | | ✔ | ✔ |
| Duyệt/Thực hiện hoàn tiền | | | | ✔ |
| Đối soát giao dịch chưa khớp | | | | ✔ |
| Sửa giá, chính sách, voucher, phòng | | | | ✔ |
| Quản lý tài khoản nhân viên | | | | ✔ |
| Xem báo cáo doanh thu toàn bộ | | | | ✔ |
| Xem nhật ký hoạt động (audit log) | | | | ✔ |
Quy tắc: kiểm tra quyền **ở backend**; khách chỉ xem được booking, QR, đơn của chính mình (chống IDOR).

## 9. Ca làm việc và đối soát quầy
- Staff **mở ca** (nhập tiền đầu ca) và **đóng ca** (đếm tiền cuối ca); hệ thống tính tiền mặt dự kiến từ các giao dịch trong ca và báo **chênh lệch**.
- Mọi đơn tại quầy gắn với ca và nhân viên tạo.
- Báo cáo cuối ngày: doanh thu theo phương thức (SePay/tiền mặt), số booking, no-show, hoàn tiền, F&B.

## 10. Thông báo
| Sự kiện | Gửi cho khách |
|---------|---------------|
| Tạo đơn (đang giữ chỗ) | Hiển thị QR + đếm ngược |
| Thanh toán thành công | Xác nhận + mã/QR |
| Trước giờ bắt đầu | Nhắc 2 giờ và 15 phút trước |
| Trước giờ kết thúc | Nhắc 10 phút trước |
| Hủy/hoàn tiền/sự cố | Thông báo kèm lý do và số tiền |
Kênh: thông báo trong web + email `[CẦN CHỐT: có làm SMS không]`.

## 11. Nội dung pháp lý và hỗ trợ (khách phải thấy được)
Điều khoản sử dụng, **chính sách hủy/hoàn tiền (khớp mục 4)**, chính sách bảo mật dữ liệu cá nhân, nội quy khu học tập, FAQ, trang liên hệ và giờ mở cửa. Chỉ thu thập dữ liệu cần thiết (họ tên, email, số điện thoại).

## 12. Vận hành hệ thống
- **Nhật ký hoạt động (audit log)** cho: sửa giá/chính sách, hủy/hoàn tiền, đổi trạng thái booking, thu hồi/cấp lại mã, đăng nhập quản trị, đối soát.
- **Sao lưu** CSDL hằng ngày, giữ 7 bản gần nhất, thử khôi phục ít nhất 1 lần.
- **Giám sát:** ghi log lỗi, kiểm tra hoạt động định kỳ (uptime), cảnh báo khi webhook thanh toán lỗi.
- **Tác vụ nền:** nhả giữ chỗ hết hạn, nhắc lịch, đánh dấu quá hạn.
- **Môi trường:** tách bản thử (SePay sandbox/dữ liệu mẫu) và bản chạy chính thức.
- **Bảo mật tài khoản:** xác minh email, đặt lại mật khẩu qua email, khóa tạm khi đăng nhập sai nhiều lần.

## 13. Việc còn cần nhóm chốt
Giá từng loại phòng và hệ số cao điểm • giờ mở cửa • tỷ lệ hạn mức 60/40 của phòng 100 chỗ • mức voucher đền bù • ngưỡng hạng thành viên • phụ phí quá giờ • có SMS hay chỉ email • combo hết ngày có hoàn tiền không.


## 14. Ghi chú khi cài đặt (đã áp dụng trong mã nguồn)
- Khuyến mãi (flash sale) và ưu đãi hạng thành viên **không cộng dồn**: lấy mức cao hơn; sau đó mới trừ voucher (1 voucher/đơn).
- Voucher kiểm tra đủ 6 điều kiện (tồn tại, hiệu lực, điều kiện đơn, mức giảm, số lượt, đối tượng). Lượt dùng được giữ (`RESERVED`) khi giữ chỗ và nhả khi hết hạn/hủy.
- Đổi lịch: cùng phòng, cùng thời lượng, trước giờ bắt đầu ≥ 12 giờ, **chỉ khung giờ có giá bằng hoặc thấp hơn**; phần chênh được tạo yêu cầu hoàn.
- Gia hạn: thanh toán trước; khoảng gia hạn được giữ cho khách trong thời gian chờ thanh toán.
- Phụ phí quá giờ: miễn phí 10 phút đầu, sau đó theo block 15 phút với hệ số 1,5 × đơn giá/giờ; thu tại quầy (tiền mặt hoặc QR), không chặn check-out.
- Điểm thưởng: 1 điểm / 1.000đ tiền phòng thực trả × hệ số hạng, chỉ cộng khi `COMPLETED`. Đổi 200 điểm lấy voucher 20.000đ (hạn 60 ngày). Chưa làm hạn dùng điểm.
- Combo: bán tối đa theo hạn mức/ngày (mặc định 40), không bán nếu ngày đó có thuê nguyên phòng lớn và ngược lại; hủy trước ngày dùng hoàn theo bậc tính từ giờ mở cửa; không hoàn sau check-in.
- Đơn đồ ăn/nước đặt kèm phòng thanh toán chung với phòng; hủy phòng thì đơn chưa chế biến được hoàn đủ, đã chế biến thì không hoàn.
- Đơn hết hạn mà vẫn có tiền chuyển thiếu thì phần đã nhận được tạo yêu cầu hoàn tự động.
- Mọi tham số số liệu nằm trong Admin → Cấu hình (`backend-node/src/services/settings.js::DEFAULTS`).

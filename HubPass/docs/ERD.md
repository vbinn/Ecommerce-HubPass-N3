# Sơ đồ CSDL (ERD) – HubPass

CSDL: SQLite. Định nghĩa đầy đủ ở `hubpass/schema.sql`. Thời gian lưu **UTC** dạng `YYYY-MM-DD HH:MM:SS`, hiển thị giờ Việt Nam (UTC+7).

```mermaid
erDiagram
  users ||--o{ bookings : "đặt"
  users ||--o{ combo_orders : "mua"
  users ||--o{ loyalty_transactions : "có"
  users ||--o{ reviews : "viết"
  users ||--o{ notifications : "nhận"
  users ||--o{ wishlist : "yêu thích"
  room_types ||--o{ rooms : "gồm"
  room_types ||--o{ promotions : "khuyến mãi"
  rooms ||--o{ bookings : "được đặt"
  rooms ||--o{ iot_devices : "có khóa"
  rooms ||--o{ reviews : "được đánh giá"
  bookings ||--o| access_codes : "cấp mã"
  bookings ||--o{ fnb_orders : "kèm đồ ăn/nước"
  bookings ||--o{ checkin_logs : "nhật ký"
  bookings }o--o| vouchers : "áp dụng"
  vouchers ||--o{ voucher_usages : "lượt dùng"
  combos ||--o{ combo_orders : "bán"
  combo_orders ||--o| access_codes : "cấp mã"
  fnb_orders ||--|{ fnb_order_items : "gồm"
  fnb_items ||--o{ fnb_order_items : "là"
  payments }o--|| bookings : "ref_type=booking"
  payments }o--|| combo_orders : "ref_type=combo_order"
  payments }o--|| fnb_orders : "ref_type=fnb_order"
  payments ||--o{ bank_transactions : "đối soát"
  payments ||--o{ refunds : "hoàn"
  shifts ||--o{ payments : "thu tiền mặt"
  users ||--o{ shifts : "mở ca"
  users ||--o{ audit_logs : "thực hiện"
```

## Nhóm bảng theo thành viên (đề xuất phân công)
| Thành viên | Bảng |
|-----------|------|
| Trí | `rooms`, `room_types`, `bookings`, `settings`, `pricing_rules`, `closed_dates` |
| Mẫn | `access_codes`, `checkin_logs`, `iot_devices`, `audit_logs` |
| Quỳnh | `reviews`, `wishlist`, `room_views` (và tọa độ sơ đồ trong `rooms`) |
| Duyên | `membership_tiers`, `loyalty_transactions`, `vouchers`, `voucher_usages`, `promotions` |
| Tùng | `users`, `auth_tokens`, `payments`, `bank_transactions`, `refunds`, `notifications`, `email_outbox` |
| Bình | `combos`, `combo_orders`, `fnb_items`, `fnb_orders`, `fnb_order_items`, `shifts` |

## Trạng thái
- **Booking:** `PENDING_PAYMENT → CONFIRMED → IN_USE → COMPLETED`; nhánh `EXPIRED`, `NO_SHOW`, `CANCELLED_BY_CUSTOMER`, `CANCELLED_BY_FACILITY`.
- **Thanh toán của đơn:** `UNPAID`, `UNDERPAID`, `PAID`, `REFUND_DUE`, `REFUNDED`.
- **Khoản thanh toán (`payments.status`):** `PENDING`, `UNDERPAID`, `PAID`, `EXPIRED`, `CANCELLED`.
- **Giao dịch ngân hàng (`bank_transactions.status`):** `MATCHED`, `UNMATCHED`, `LATE`, `OVERPAID_DUP`, `IGNORED`, `RESOLVED`.

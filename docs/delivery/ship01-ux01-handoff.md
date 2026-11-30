# SHIP01 · Nghiệm thu và bàn giao UX01

Owner chọn UX01 `1636386` làm mốc và yêu cầu tích hợp `main`. SHIP01
ghi kết quả nghiệm thu và lộ trình. Store PWA và Admin Web dùng backend
ADMIN05 `94eda30` với PostgreSQL schema V15. [Spec UX01](ux01-delivery/spec.md).

## Kiểm trên dữ liệu tổng hợp

| Phạm vi | Kết quả |
| --- | --- |
| Store | SHIFT01 và REPORTON01 đạt 4/4 ca trên Chromium 390×844 và 1440×1024. Lối vào theo vai, đúng lô, Back/focus và lượng trong báo cáo đã chốt đều đạt. |
| Admin | UX01 Overview, ADMIN04 và ADMIN05 đạt 8/8 ca ở cùng hai viewport. Đã kiểm mở dữ liệu KPH, quyền hiện có, kích hoạt cửa hàng, đổi mật khẩu tạm và cấp/thu hồi từng nhánh. |
| Catalog | C02 đã đạt trên đúng revision UX01 ở hai viewport, gồm xem trước, xuất bản và tra cứu Store. |
| Frontend | `npm run verify` trên UX01 đạt 449 test, kiểm contract và build hai ứng dụng. |
| Backend | `./backend/mvnw -f backend/pom.xml verify` đạt 105/105 test trên Java 21 và PostgreSQL 17 Testcontainers, gồm clean migration đến V15. |
| File KPH | Xuất đạt ở 390×844 và 1440×1024. Workbook chỉ có phiếu đã duyệt, đúng tên hàng và người duyệt, khổ ngang. Ảnh nhúng khớp SHA-256 của ảnh đóng dấu private. |

### Lệnh kiểm lại Store và Admin

```sh
E2E_SHIFT01=true E2E_REPORTON01=true E2E_APP_URL=http://127.0.0.1:4811 \
  npm --prefix e2e test -- shift01-start-of-shift.spec.ts reporton01-date-reports.spec.ts

E2E_UX01=true E2E_ADMIN04=true E2E_ADMIN05=true \
  E2E_APP_URL=http://localhost:4810 E2E_ADMIN04_STORE_URL=http://127.0.0.1:4811 \
  npm --prefix e2e test -- ux01-admin-overview.spec.ts admin04-administration.spec.ts admin05-delegated-roles.spec.ts
```

## Thử preview

Mở [Store PWA](http://127.0.0.1:4811/) bằng `manager.admin03` hoặc
`employee.admin03`, và [Admin Web](http://localhost:4810/) bằng
`chain.admin03` hoặc `catalog.admin03`. Cả hai dùng mật khẩu fixture
`admin-e2e-password`. [Hai đường thử ngắn](ux01-delivery/spec.md#cách-thử-bản-bàn-giao).

Nghiệm thu trên iPhone thật, xem/in workbook bằng Microsoft Excel và
môi trường đích tiếp tục theo dõi riêng. Trong lượt này iPhone ghép đôi
không khả dụng và máy kiểm thiếu Excel.

## Tiến độ và khoảng cách tới target

UX01 là mốc bàn giao cho vòng tối ưu UI/UX tiếp theo. Sau khi chốt vòng đó,
dựng demo gần production với dữ liệu tổng hợp, thử vận hành và diễn tập
khôi phục trước khi mở thí điểm. [Thứ tự công việc](../NEXT.md).

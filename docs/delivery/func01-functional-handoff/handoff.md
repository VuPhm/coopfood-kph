# FUNC01 · Tính năng Store và Admin trước tối ưu giao diện

Branch local `store-app/func01-functional-handoff`, base `4b81461` (SHIFT01).
Chốt luồng vận hành đã có trên candidate đầu ca, sửa một điểm mất ngữ cảnh
đã tái hiện trong Báo cáo, rồi giao owner thử. Phạm vi dữ liệu và quyền theo
[kịch bản KPH](../../product/KPH_APPROVAL_SCOPE.md),
[hợp đồng DATE](../../product/DATE_DURABLE_CONTRACT.md) và
[REPORTON01](../reporton01-date-snapshots.md).

## Team và kiểm tính năng

| Phần | Kết quả trên fixture mới |
| --- | --- |
| KPH, Store và Admin | CHAIN01 đạt. Nhân viên gửi ảnh, cửa hàng trưởng đúng store duyệt, vùng và chuỗi thấy cùng ID/trạng thái/ảnh trong scope. Quản lý cửa hàng khác nhận 403. Lookup giữ SKU `000042`, NCC `000007`; NOT_FOUND giữ barcode cho nhập tay. |
| Xuất KPH | KPHON04 đạt trên 390×844 và 1440×1024. Duyệt/từ chối lưu qua reload, tải thêm giữ chọn, đổi bộ lọc đặt lại lựa chọn. Excel chỉ có phiếu hợp lệ đã chọn, cột R đúng người duyệt, ảnh stamped khớp SHA. Cross-region 403, ảnh anonymous 401, thu hồi quyền tác động request tiếp theo và fixture đã khôi phục membership. Quản lý vùng/chuỗi không có REVIEW trên discovery nhưng xuất được phiếu đúng scope. |
| DATE và Thông báo | Nhân viên mở lô `FUNC01-DATE-7601ded0` đúng từ Thông báo và gửi KPH 0,37525 kg có ảnh, còn 0,875 kg. Quản lý hẹn một ngày, dòng rời Thông báo và focus về tiêu đề. Nhân viên tải lại vẫn thấy đúng lượng, lịch chung và một receipt. Hai lượt dùng 390×844 và 1440×1024. |
| Điều phối | Build backend từ source, PostgreSQL 18 mới lên Flyway V13, seed ADMIN03/LOOKUP/CHAIN01. Tách lượt CHAIN01 đếm phiếu khỏi lượt DATE tạo phiếu vì cùng ghi vào store 001. |

Chạy các lệnh sau lần lượt trên fixture. Script export tạm đổi quyền nhân viên.

```sh
STORE_URL=http://127.0.0.1:4802 ADMIN_URL=http://localhost:4803 node e2e/scripts/check-chain01-store-admin.cjs
STORE_URL=http://127.0.0.1:4802 node e2e/scripts/check-kphon04-review-export.cjs
FUNC01_STORE_URL=http://127.0.0.1:4802 FUNC01_WORKTREE="$PWD" node .local/runtime/func01/evidence/date-browser.cjs
```

Workbook và JSON kiểm KPH nằm trong `.local/verification/chain01-kphon04-review-export`.
Script DATE và log kỹ thuật nằm trong `.local/runtime/func01`. Ảnh và workbook
chỉ dùng dữ liệu tổng hợp.

`E2E_SHIFT01=true E2E_REPORTON01=true E2E_APP_URL=http://127.0.0.1:4802 npm --prefix e2e test -- shift01-start-of-shift.spec.ts reporton01-date-reports.spec.ts --reporter=line --output=.local/test-output/func01`
đạt 4/4 trên hai viewport. Đọc lại bản chốt vẫn là 1,2345 kg khi lô nguồn đổi
thành 2,5 kg. Desktop mô phỏng mất phản hồi sau lưu rồi retry, lịch sử vẫn
chỉ có một bản. Ảnh chụp màn chọn lô và lịch sử nằm trong thư mục kết quả E2E.

`VITEST_MAX_WORKERS=2 VITE_STORE_APP_MOCK=false VITE_STORE_APP_ONLINE=true npm run verify`
đạt trên candidate cuối. Tổng 445 test, TypeScript, contract lock (46 tài nguyên,
38 fixture API), generated client, build Admin và Store online/PWA đều đạt.
Giới hạn worker giữ kiểm thử trong timeout trên máy này. Build backend dùng
`./backend/mvnw -q -o -f backend/pom.xml -DskipTests package` với JDK 21.

## Tối ưu giao diện

- Báo cáo online. Back trình duyệt từ preset về menu; từ bản đã chốt về đúng
  lịch sử và điều kiện tìm. Từ xác nhận lưu, Back về lịch sử theo CTA trên màn.
  Team đã tái hiện lúc preset rơi về Trang chủ trước khi sửa.
- Sau lượt owner, ưu tiên chọn lọc cơ chế giữ ô nhập khi gián đoạn từ diff UI10,
  kiểm draft và focus qua xác minh lại phiên/scope. Tách actor ở Store/Admin khi
  thử hai vai. Nếu bàn phím che dòng cuối/nút lưu, xử lý ngay theo màn tái hiện.
- Quyết định shell theo quyền để owner xác nhận riêng: Home đã lọc report theo
  REPORT, sidebar desktop và ô gần nhất mobile còn cùng registry. Admin landing
  nêu số minh họa; Phiếu KPH cung cấp dữ liệu thật theo scope.

## Bàn giao owner

Mở [Store online](http://127.0.0.1:4802/) và
[Admin](http://localhost:4803/) bằng hai hostname trên để phiên dùng cùng profile
trình duyệt không đè nhau. Dùng [tài khoản và mật khẩu mẫu](../admin03-store-membership/handoff.md).

1. Quản lý Store chọn 001, mở `SHIFT01-LOT-2`, đọc 2,5 kg rồi Back/Đóng để
   về đúng dòng. Thử Báo cáo kỳ → Hàng cần chú ý → Back, rồi mở Lịch sử và
   quay lại từ một bản bất kỳ. Ghi điểm phải đoán hoặc mất ngữ cảnh.
2. Nhân viên mở Lập phiếu KPH. Trên iPhone thật thử camera/quyền OS, bàn phím,
   nút cuối và chuyển ứng dụng giữa lúc gõ. Dùng môi trường iPhone truy cập
   được khi có, vì hai URL preview ở trên là loopback trên máy này.
3. Trên Admin dùng `chain.admin03`, mở Phiếu KPH store 001 và đối chiếu phiếu
   `1a5d1dbd-676d-4414-96b7-779e538bd438`. Xem và thử in workbook mẫu bằng Excel thực.

Thiết bị thật, Alpha/Delta/Beta, full backend Testcontainers và restore theo
môi trường đích còn mở. C02 catalog publish, push/unread và rollout là các
quyết định riêng. Technical PASS và nghiệm thu owner là hai mốc.

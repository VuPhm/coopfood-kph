# ADMIN04 · Hoàn thiện quản trị cửa hàng, tài khoản và quyền

Candidate bắt đầu từ FUNC01 `abc9e52`. Owner ưu tiên tính năng Admin trước
tối ưu UI/UX. Dùng Admin shell và form hiện có. Nguồn authority là
[P01](../../product/PROVISIONING_POLICY.md), [ADR0004](../../adr/0004-scoped-management-hierarchy.md)
và [ADR0005](../../adr/0005-password-hash-migration.md).

| Bề mặt | Hành vi và phạm vi |
| --- | --- |
| Cửa hàng | Chain xem toàn chuỗi, tạo inactive và chọn vùng, sửa tên/chuyển vùng. Region xem và đổi tên cửa hàng đúng vùng active. Hai vai kích hoạt đúng scope khi cùng lúc có vùng active và quản lý active. Dùng lifecycle hiện có để đặt lịch ngừng hoạt động từ 30 ngày và thực thi khi đến hạn. |
| Tài khoản | Chain tạo username immutable, đổi tên, khóa, mở lại và cấp lại mật khẩu tạm cho người khác. Tài khoản không có quyền mặc định. Mật khẩu tạm vào phiên giới hạn, cần tự đổi rồi đăng nhập lại. Khóa hoặc reset vô hiệu phiên cũ ở request kế tiếp. |
| Quyền | Chain cấp/thu hồi quyền toàn chuỗi và quyền quản lý vùng. Dùng màn Quyền cửa hàng hiện có để cấp/đổi/thu hồi EMPLOYEE/STORE_MANAGER, hỗ trợ store đang chuẩn bị kích hoạt. Scope Region giữ theo vùng active. |
| Bảo toàn | Mọi mutation có audit/lý do. Tên đăng nhập và mã cửa hàng giữ nguyên khi sửa. Scope quyết định ở server. Last-admin/last-manager, CSRF, vùng active và lịch ngừng hoạt động được kiểm trong giao dịch. |

Nghiệm thu kỹ thuật trên fixture. Tạo người dùng, đổi mật khẩu lần đầu,
chuẩn bị cửa hàng mã có số 0 đầu, gán cửa hàng trưởng, kích hoạt, sửa tên,
gán rồi thu hồi quyền, khóa rồi mở tài khoản và đặt lịch ngừng hoạt động.
Xác minh truy cập qua API sai vùng, phiên cũ sau khóa/reset, bảo vệ quản lý
cuối, audit và rollback giao dịch. Bootstrap/recovery chỉ ở lane vận hành.

## Kiểm kỹ thuật

- PostgreSQL 18 sạch chạy Flyway V1–V14. Diễn tập V13 → V14 trên DB tổng hợp
  thứ hai giữ tài khoản đang hoạt động và credential version, với cờ buộc đổi
  mật khẩu mặc định tắt cho tài khoản cũ.
- Playwright 2/2 ở 390×844 và 1440×1024. Tạo và sửa tài khoản, cửa hàng, gán
  quản lý khi cửa hàng chưa kích hoạt, kích hoạt và đặt lịch ngừng hoạt động.
  Kiểm cả quyền vùng/toàn chuỗi, 403 khi sửa sai vùng, last-manager,
  phiên cũ sau khóa/mở lại và reset, cùng lần đổi mật khẩu tạm qua Store.
- HTTP fixture bổ sung chặn mutation thiếu CSRF và tự thu hồi CHAIN_ADMIN.
  Khi kích hoạt và thu hồi quản lý duy nhất chạy đồng thời, một request
  đạt và request kia nhận 409. DB giữ trạng thái nhất quán. Audit có lý do,
  actor và target, không có trường credential. CHAIN01 Store → Admin đạt lại.
- Backend identity và giới hạn đăng nhập 17/17. Admin Vitest 31/31, Store
  session/online 17/17. TypeScript, build Admin
  và Store online/PWA đạt. Contract lock đạt 53 tài nguyên và 45 API fixtures.
  Credential dùng encoder và blocklist P05, với giới hạn đăng nhập cục bộ
  theo địa chỉ kết nối. Cấu hình proxy/rate limit của môi trường đích thuộc rollout.
- Full backend Testcontainers cần Docker. Evidence HTTP dùng backend thật và
  PostgreSQL fixture, cộng với các bộ kiểm identity mục tiêu. Owner nghiệm thu
  và kiểm trên môi trường đích còn chờ.

```sh
E2E_ADMIN04=true E2E_APP_URL=http://localhost:4804 E2E_ADMIN04_STORE_URL=http://127.0.0.1:4805 npm --prefix e2e test -- admin04-administration.spec.ts --reporter=line
STORE_URL=http://127.0.0.1:4805 ADMIN_URL=http://localhost:4804 node e2e/scripts/check-chain01-store-admin.cjs
```

Log, diễn tập concurrency và audit nằm trong `.local/runtime/admin04`.

## Tiến độ và khoảng cách tới target

Ba nhóm quản trị đã có luồng online trên ADMIN04. Owner có thể mở
[Admin](http://localhost:4804/#stores) bằng `chain.admin03` trên
[fixture ADMIN03](../admin03-store-membership/handoff.md). Thử chuẩn bị một
cửa hàng, gán cửa hàng trưởng rồi kích hoạt; dùng [Store online](http://127.0.0.1:4805/)
để kiểm tài khoản tạm ở hostname riêng. Đổi trạng thái qua màn Tài khoản hoặc
đặt lịch ngừng hoạt động từ màn Quản lý cửa hàng.

Bootstrap/recovery cho admin đầu tiên và C02 catalog publish còn là hai
khoảng trống riêng nếu cần vận hành trên môi trường mới. Tối ưu UI/UX chờ
owner chốt phạm vi tính năng và luồng quản trị.

# ADMIN05 · Toàn quyền và quyền theo nhiệm vụ

Nối ghi chú READY01 `7185fef`. Dùng mô hình một cấp toàn quyền và các quyền
theo nhiệm vụ có thể cấp độc lập. [Tham khảo quyền truy cập Trang của Meta](https://en-gb.facebook.com/business/learn/lessons/facebook-creator-page-roles).

| Quyền | Phạm vi thử nghiệm |
| --- | --- |
| Toàn quyền quản trị (`CHAIN_ADMIN`) | Toàn bộ Admin Web, bao gồm Catalog, Hồ sơ cửa hàng, tài khoản, cấp/thu hồi quyền và lifecycle trong phạm vi chuỗi. |
| Catalog (`CATALOG_ADMIN`) | Kiểm CSV, staging, xem trước và xuất bản Catalog trong phạm vi chuỗi. |
| Hồ sơ cửa hàng (`STORE_ADMIN`) | Xem danh mục cửa hàng/vùng toàn chuỗi, tạo cửa hàng inactive, sửa tên và kích hoạt theo guard hiện có. |

Một tài khoản có thể đồng thời giữ cả hai nhánh. Chỉ tài khoản toàn quyền
được cấp/thu hồi nhánh hoặc toàn quyền, mỗi thay đổi ghi audit. Thu hồi một
nhánh có hiệu lực ở request kế tiếp và các quyền khác vẫn hoạt động. Store
Admin không được chuyển vùng, đặt lịch ngừng hoạt động, truy cập hồ sơ tài
khoản, cấp quyền cửa hàng hay theo dõi KPH nếu thiếu vai trò phù hợp. Quản lý
vùng vẫn dùng assignment theo vùng. Duyệt KPH cần cửa hàng trưởng đúng store
theo quyết định hiện hành. Giữ guard admin cuối và credential/reset của P01.

Tái sử dụng bảng `user_roles`, API cấp từng quyền, phiên đăng nhập và Admin
shell. Migration V15 mở role mới và giữ dữ liệu quyền đã có. Màn quyền hiển thị
cấp toàn quyền tách khỏi hai nhánh và quản lý theo vùng. Nhãn hai nhánh dùng
tạm để owner bổ sung sau.

Nghiệm thu bằng tài khoản toàn quyền cấp hai nhánh cho cùng một người, người
đó thực hiện được việc ở cả hai nhánh, bị từ chối truy cập tài khoản và tự cấp
quyền, rồi mất đúng một nhánh trong cùng phiên khi owner thu hồi.

## Kiểm và bàn giao

- READY01 trả 403 khi tài khoản chỉ có `CHAIN_ADMIN` mở Catalog. ADMIN05 đã
  kiểm quyền truy cập và upload/publish bằng tài khoản chỉ có `CHAIN_ADMIN`.
- JAR Java 21 áp migration V15 lên PostgreSQL 18 fixture đã có V14 và dữ liệu.
  Hai grant ban đầu còn nguyên. Đối chiếu audit cấp và thu hồi từng nhánh theo
  đúng actor toàn quyền.
- Playwright ADMIN05 tại 390×844 và 1440×1024 kiểm thao tác cấp hai nhánh, tạo
  cửa hàng, điều kiện kích hoạt, từ chối tự cấp toàn quyền và thu hồi Catalog
  trong cùng phiên. Hai luồng ADMIN04 và C02 cũng chạy ở cả hai viewport.
- Java 21 đạt 15 test identity/security/architecture. Admin đạt 34 test, kiểm
  TypeScript, build và Contract Lock đạt. Sáu test HTTP catalog và ba test
  parser đạt với datasource PostgreSQL native trên bản sao tạm của suite
  do máy thiếu Docker.

Admin preview dùng dữ liệu tổng hợp. Đăng nhập `chain.admin03` với mật khẩu
fixture `admin-e2e-password`, mở **Tài khoản → Quyền quản trị** của
`employee.admin03`. Cấp một quyền trong nhóm **Theo nhiệm vụ**, mở lại để
cấp nhánh còn lại. Hai nhãn cùng xuất hiện trên thẻ tài khoản. Đăng nhập tài
khoản thử trong phiên riêng để xem Catalog và Quản lý cửa hàng. Batch
`ready01-vi-du.csv` đã có trong staging để thử tiếp luồng READY01.
[Admin Web](http://localhost:4808/).

## Tiến độ và khoảng cách tới target

Candidate có một cấp toàn quyền và 2/2 nhánh mẫu có chức năng. Nhánh mới sẽ
được bổ sung theo quyền nghiệp vụ owner chốt sau. Dùng ADMIN05 làm mốc nghiệm
thu trước vòng UI/UX theo [lộ trình](../../NEXT.md). Bàn giao môi trường đích
và nghiệm thu thiết bị thật tiếp tục theo dõi riêng.

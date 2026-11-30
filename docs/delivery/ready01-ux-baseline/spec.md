# READY01 · Hoàn tất hai luồng trước UI/UX

Base ADMIN04 `c4b8b80`. Hoàn thành luồng vận hành còn mở bằng dữ liệu tổng hợp.
Giữ Admin shell và form hiện có. Technical PASS và nghiệm thu owner là hai mốc.

## OPS03 · Khởi tạo và khôi phục quản trị chuỗi

Theo [P01](../../product/PROVISIONING_POLICY.md) và
[ADR0005](../../adr/0005-password-hash-migration.md). Hai lệnh local chạy từ artifact,
kết nối DB đã migration. Nhận mật khẩu tạm từ stdin/TTY, giữ nguyên Unicode và
khoảng trắng, áp lại PasswordPolicy và encoder hiện hành. Không có mặc định hoặc
HTTP endpoint. Lệnh không khởi chạy web server, không ghi secret/PII trong output.

- Bootstrap chỉ khi chưa có lịch sử CHAIN_ADMIN. Tạo tài khoản mới active,
  CHAIN_ADMIN, RESET_REQUIRED, không có quyền cửa hàng được gán. Ghi audit
  ADMIN_BOOTSTRAPPED với actor null và source operator. Hai lần chạy đồng thời
  chỉ một lần thành công.
- Recovery chỉ khi có lịch sử và DB có zero CHAIN_ADMIN active. Operator chỉ định
  tài khoản quản trị chuỗi cũ có role hoặc audit chứng minh. Mở lại target,
  khôi phục CHAIN_ADMIN khi cần, tăng credential version, buộc tự đổi mật khẩu.
  Ghi ADMIN_RECOVERED với actor null và source operator. Khi có admin active,
  command từ chối. Guard, thay đổi credentials/role và audit cùng transaction.
- Kiểm DB mới, lần hai bị chặn, recovery có active admin bị chặn, recovery khi
  zero active, phiên cũ invalid và session mật khẩu tạm bị giới hạn. Chạy trên
  PostgreSQL fixture riêng; hướng dẫn custody môi trường đích chờ owner rollout.

## C02 · Xuất bản catalog

Candidate dùng **một batch CSV đầy đủ làm một phiên bản**. Màn xác nhận chỉ rõ
số UPC hiện hành vắng trong batch để người có quyền quyết định trước khi xuất
bản. Phiên bản trước được giữ. Mã NCC, SKU và UPC giữ chuỗi. C01 upload vẫn
chỉ kiểm tra/staging. Một SKU có đúng một NCC được gán NCC đó; nhiều NCC thì
người xuất bản chọn rõ từng SKU từ danh sách trong batch.

Chỉ active CATALOG_ADMIN được xem preview và publish, giữ CSRF và session
restriction. Backend đọc toàn batch VALIDATED và giữ nguyên các mã dạng chuỗi.
Mỗi SKU đa NCC phải có đúng một lựa chọn hợp lệ. Tạo phiên bản, đổi current và
ghi audit trong cùng giao dịch PostgreSQL. Serialize publish kể cả khi chưa có current. Mỗi source batch
tạo tối đa một version. Retry batch đã chốt trả receipt cũ với replayed=true,
không kích hoạt lại version retired. Từ chối mapping khác đã chốt, batch lỗi,
base current thay đổi hoặc SKU/NCC không hợp lệ. Lookup dùng current, KPH đã
lưu đọc snapshot cũ.

### Wire cho Admin

- GET `/api/v1/admin/catalog/imports/{batchId}/publish-preview`
  (`getCatalogPublishPreview`) trả `CatalogPublishPreview` với
  `currentVersionId: string|null`, `currentVersionNumber: number|null`,
  `skuCount: number`, `barcodeCount: number`, `supplierCount: number`,
  `removedBarcodeCount: number` và `choices: CatalogPrimarySupplierChoice[]`.
  Mỗi choice gồm `skuCode: string`, `productName: string` và
  `suppliers: {code:string,name:string}[]`. Thứ tự theo mã và ổn định.
  Chỉ dùng với batch VALIDATED có ít nhất một UPC và toàn bộ UPC hợp lệ với
  lookup. Số UPC thiếu so với current được tính trên toàn bộ phiên bản.
- POST `/api/v1/admin/catalog/imports/{batchId}/publish`
  (`publishCatalogImport`) nhận `CatalogPublishRequest` gồm
  `expectedCurrentVersionId: string|null`, `primarySuppliers:
  {skuCode:string,supplierCode:string}[]`, `reason: string`.
  Reason 1–500, lựa chọn chỉ dành cho SKU đa NCC, đủ và không trùng.
  Trả `CatalogPublishReceipt` gồm `batchId: string`, `catalogVersionId: string`,
  `versionNumber: number`, `publishedAt: string`, `replayed: boolean`
  với 201 lần đầu/200 replay. 403 sai quyền, 404 batch thiếu, 409
  `CATALOG_CURRENT_CHANGED` khi phiên bản hiện hành đã đổi,
  `CATALOG_IMPORT_NOT_VALIDATED` khi batch chưa đủ điều kiện, và
  `CATALOG_PUBLISH_MAPPING_CHANGED` khi replay dùng mapping khác. Lựa chọn
  hoặc lý do không hợp lệ trả 422. Tải lại bản xem trước trước khi thử tiếp.
- Admin trên batch VALIDATED mở preview, hiển thị version/mức thay thế,
  cho lựa chọn NCC chính, lý do và xác nhận. Danh sách cần chọn dùng trang ngắn
  nếu dài, giữ lựa chọn cùng batch. Batch PUBLISHED hiện trạng thái đã xuất bản.
  Kiểm thực thi qua API và Admin rồi đối chiếu barcode Store.

## Phân việc

| Phần | Writer | Bàn giao |
| --- | --- | --- |
| OPS03 | Agent vận hành | CLI, contract P01, runbook, bằng chứng độc lập |
| C02 API | Agent catalog backend | PostgreSQL, OpenAPI, ví dụ/client, test backend |
| C02 Admin | Agent catalog frontend | Dùng form/Admin shell hiện có, test tương tác |
| READY01 | Điều phối | Ghép patch theo phạm vi, PostgreSQL fixture và cổng Store/Admin cuối |


## Kiểm kỹ thuật

- `npm run verify` với Store online đạt 448 test, TypeScript, build Admin/PWA
  và kiểm schema sinh từ OpenAPI. Maven Java 21 `verify` với ba lớp test
  identity/security/architecture đạt 15/15 và đóng gói JAR.
- OPS03 chạy từ JAR Java 21 trên PostgreSQL 18 đã migration đến V14. Hai bootstrap
  đồng thời chỉ tạo một admin. Recovery có lịch sử nhưng mất role hoạt động, phiên
  cũ bị từ chối và phiên mật khẩu tạm buộc đổi mật khẩu. Kiểm mật khẩu được ẩn ở
  TTY. [Lệnh, kết quả và giới hạn](../ops03-admin-recovery/runbook.md).
- C02 kiểm bằng PostgreSQL 18 và HTTP thật. Hai lượt xuất bản đầu đồng thời trả
  201 và 409, một phiên bản hiện hành và một audit. Khi DB từ chối ghi audit, toàn
  bộ lần xuất bản rollback. Kiểm quyền, CSRF, mapping NCC, replay, UPC bị bỏ và
  snapshot KPH. Sáu ca HTTP dùng cùng test với cấu hình datasource PostgreSQL
  native tạm vì máy thiếu Docker. Ba test parser CSV đạt.
- Playwright `E2E_C02=true npm --prefix e2e test -- c02-catalog-publish.spec.ts`
  đạt 2/2 tại 390×844 và 1440×1024. Admin xem trước, chọn NCC và xác nhận.
  Store thấy UPC và NCC mới, lịch sử KPH đọc đúng snapshot cũ. Kiểm thêm
  trên form KPH mobile xác nhận tên hàng và NCC tự điền từ bản mới.
  [Test C02](../../../e2e/tests/c02-catalog-publish.spec.ts).
- Playwright `E2E_ADMIN04=true npm --prefix e2e test -- admin04-administration.spec.ts`
  đạt 2/2 trên fixture READY01 tại hai viewport. Một lượt mobile trước đó gặp
  lỗi kích hoạt cửa hàng. API trả 200 khi thử lại cửa hàng đó, và hai lượt
  mobile sau đạt. Lần chạy đầu thiếu mã phản hồi để xác định nguyên nhân.
- `node e2e/scripts/check-chain01-store-admin.cjs` trên fixture READY01 đạt.
  Cửa hàng trưởng ngoài scope nhận 403. Quản lý vùng và chuỗi đọc đúng phạm vi.

Ca cố tình từ chối ghi audit kiểm chứng rollback, đồng thời cho thấy bộ xử lý
lỗi chung đang trả 403 khi SQL lỗi không được xử lý. Sau khi bỏ lỗi giả lập,
publish cùng batch thành công.

## Thử trên localhost

Preview dùng JAR READY01 và PostgreSQL fixture tổng hợp. Tài khoản demo bên dưới
dùng mật khẩu fixture `admin-e2e-password`.

1. [Admin Web](http://localhost:4806/) với `catalog.admin03`. Mở **Catalog**, chọn
   batch `ready01-vi-du.csv` đã kiểm tra, rồi bấm **Xem trước xuất bản**. Màn hình
   hiện một UPC hiện hành vắng trong batch và yêu cầu chọn một trong hai NCC cho
   SKU `000042`. Có thể nhập lý do, xác nhận và xuất bản trên fixture để thấy
   số phiên bản mới.
2. [Store PWA](http://127.0.0.1:4807/) với `employee.admin03`. Sau khi xuất bản,
   tra UPC `0890123456789` trong luồng KPH tại cửa hàng mẫu. Kết quả là
   **Sản phẩm mẫu READY01**, SKU `000042` và NCC vừa chọn.
3. Dùng Admin Web với `chain.admin03` để xem luồng cửa hàng, tài khoản và quyền
   từ ADMIN04. Đối chiếu [runbook OPS03](../ops03-admin-recovery/runbook.md)
   khi bàn giao quyền thực thi trên môi trường đích.

## Tiến độ và khoảng cách tới target

READY01 bổ sung 2/2 luồng chuẩn bị cho tối ưu UI/UX. Owner cần xác nhận cách
thay danh mục và chọn NCC chính, cùng quy trình bàn giao quyền operator. Sau
bước đó dùng READY01 làm mốc tối ưu UI/UX. Nghiệm thu thiết bị thật, Alpha/Delta/
Beta, khôi phục DB và ảnh private, tích hợp và triển khai được theo dõi trong
[lộ trình](../../NEXT.md).

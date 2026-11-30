# UX01 · Thao tác Store và Admin trước bàn giao

Base `94eda30` (ADMIN05), theo ghi chú hiện hành và REVIEW01 `7e4cbee`.
Mục tiêu là nhận ra việc tiếp theo, đọc thông tin để quyết định và quay về
đúng chỗ sau khi hoàn thành. Dùng Co.op Fresh, logo và component đang có.
[Phạm vi nghiệp vụ](../../product/STORE_APP_CONTRACTS.md) ·
[UI DNA](../../product/STORE_APP_UI_DNA.md) ·
[Mốc phân quyền](../admin05-delegated-roles/spec.md).

## Store PWA

- Home online của cửa hàng trưởng đưa việc quá hạn và phiếu chờ duyệt lên
  trước. Với nhân viên, lối lập KPH nổi bật và các công cụ đúng quyền. Giữ
  đường vào hai loại phiếu và các trạng thái chờ, rỗng, thử lại.
- Dòng quá hạn cho thấy đúng mã lô, HSD và lượng còn theo dõi để phân biệt
  hai lô cùng tên. Chi tiết online đưa cùng các thông tin lên trước ghi
  chú/hành động, giữ dấu hiệu thiếu NSX khi áp dụng. Từ Home hoặc Thông báo,
  mở đúng ID, đóng hoặc Back trở về nguồn và trả focus đúng dòng.
- Dùng báo cáo và form KPH hiện hành để kiểm đường đi và quay lại, giữ hành vi
  snapshot, nhập liệu, bàn phím, lịch nhắc và ảnh theo contract.

## Admin Web

- Tổng quan online mở các tác vụ thật theo quyền. Người giám sát thấy lối
  vào **Phiếu KPH**, tài khoản toàn quyền thấy quản lý cửa hàng/tài khoản,
  tài khoản theo nhiệm vụ chỉ thấy nhánh được phép. Đi vào các workspace
  hiện hành với scope đã xác minh và giữ deep link. Tổng quan dùng dữ liệu
  vận hành hoặc tác vụ trực tiếp, không trình bày số giả như số đang chạy.
- Cải thiện khả năng đọc màn cấp/thu hồi quyền. Tên tài khoản đích, toàn quyền,
  các quyền theo nhiệm vụ đã cấp và thao tác kế tiếp dễ thấy. Lý do và trạng
  thái lưu rõ ràng. Giữ một giao dịch theo quyền và guard của ADMIN05.
- Rà khả năng đọc và thao tác mobile với các dialog bị tác động. Giữ nội dung
  xác nhận có hậu quả, gồm thay toàn bộ batch và số UPC rời danh mục.

## Kiểm và phạm vi giao việc

| Phần | Phạm vi writer |
| --- | --- |
| Store | `apps/store-pwa/src/**` |
| Admin | `apps/admin-web/src/**` |
| Kiểm thử | `e2e/tests/**` cho hành vi UX01 và hướng dẫn kiểm lại cho điều phối |
| Tích hợp | `docs/**`, chạy preview và ghép diff trên worktree UX01 |

- Dùng Playwright headless 390×844 và 1440×1024. Store kiểm hai lô cùng tên,
  mở/tìm đúng lô, Back/focus và lối KPH theo vai. Kiểm một lượt
  Thông báo → Báo cáo → Lịch sử với dữ liệu online. Admin kiểm quyền toàn
  phần và hai nhánh, mở lối dẫn và phản hồi cấp/thu hồi. Chụp màn có mục
  tiêu và kiểm tràn ngang.
- Backend, OpenAPI, database, token chung, quyền và hành vi nghiệp vụ lấy
  theo ADMIN05. Thử lại trên cùng JAR và PostgreSQL V15 với fixture tổng hợp.
  Thiết kế shell tổng thể, phần cứng iPhone, Excel thật, rollout và Pages
  cutover thuộc mốc riêng.

## Cách thử bản bàn giao

Hai đường dẫn dùng cùng backend ADMIN05 và dữ liệu tổng hợp. Mật khẩu của
các tài khoản thử là `admin-e2e-password`.

1. Trên [Store PWA](http://127.0.0.1:4811/) đăng nhập `manager.admin03`, mở
   cửa hàng 001. Tìm **SHIFT01-LOT-2** trong hai lô “Sữa chua ca mẫu”.
   Chi tiết hiện HSD **02/01/2000** và còn theo dõi **2,5 kg**. Đóng để kiểm
   vị trí và focus của dòng vừa mở. Với `employee.admin03`, tìm nút
   **Lập phiếu KPH** và thử vào đúng loại phiếu.
2. Trên [Admin Web](http://localhost:4810/) đăng nhập `chain.admin03`, dùng
   **Xem phiếu KPH** từ Tổng quan rồi quay lại. Vào **Quản lý tài khoản**
   và mở quyền của `catalog.admin03`; phần quyền hiện có hiển thị Catalog.
   Thử lại Tổng quan bằng tài khoản đó để xem lối vào Catalog theo vai.
   Batch `ux01-catalog-mau.csv` đã ở staging để xem xác nhận trên mobile.

Ghi nơi phải đoán, mở sai lô hoặc mất ngữ cảnh. Trong lượt thực địa, xem
thêm iPhone thật và Excel theo [lộ trình](../../NEXT.md).

## Kết quả kiểm kỹ thuật

- `npm run verify` với Store online đạt 449 test, TypeScript, Contract Lock
  và build của cả hai ứng dụng.
- Playwright với JAR ADMIN05 và PostgreSQL 18 V15 đạt 12 ca ở 390×844 và
  1440×1024. Bốn ca Store bao gồm SHIFT01 và REPORTON01. Bốn ca Tổng quan
  UX01 kiểm KPH qua API, Back, quyền hiện có và Catalog theo vai. Bốn ca
  ADMIN05/C02 kiểm cấp/thu hồi nhánh và luồng xuất bản còn hoạt động.
- `node e2e/scripts/check-chain01-store-admin.cjs` đối chiếu cùng phiếu KPH
  từ Store đến Admin, quản lý đúng cửa hàng duyệt và truy cập ngoài scope
  trả 403.
- Kiểm ảnh màn Home, chi tiết DATE, Tổng quan Admin và hộp thoại quyền trên
  desktop/mobile. Bản Catalog giữ cảnh báo thay phiên bản đọc được và nút
  xác nhận có thể tiếp cận khi cuộn.

## Tiến độ và khoảng cách tới target

Hai bề mặt ưu tiên đã có candidate qua kiểm kỹ thuật. Owner thử nhận biết
việc tiếp theo và quay về ngữ cảnh trong preview. Sau đó tiếp tục Alpha/Delta/
Beta, iPhone và Excel thật trên revision được chọn.

# SHIFT01 · Việc đầu ca và chi tiết lô DATE

Candidate Store online từ `ff1eccb` (REPORTON01). Hồ sơ quyết định phạm vi tại
`7e4cbee:docs/qa/review01/REVIEW.md`, gồm bản phác thảo so sánh
và hai lô cùng tên. Candidate để owner thử trước khi chốt bản tích hợp.

## Kết quả cần đạt

1. Cửa hàng trưởng chọn đúng lô quá hạn từ Trang chủ, đọc được mã lô, HSD,
   số ngày quá hạn và lượng còn theo dõi trước khi mở. Mở chi tiết đúng ID,
   đóng rồi tiếp tục tại dòng vừa chọn.
2. Nhân viên có quyền CREATE tìm thấy lối “Lập phiếu KPH” ngay trên Trang chủ.
   Lối này mở màn KPH hiện có để chọn biểu mẫu. Người có REVIEW thấy lối
   “Phiếu chờ duyệt”, mở danh sách với lọc PENDING và giữ hai tab loại phiếu.
3. Từ Thông báo, người dùng phân biệt được hai lô cùng tên bằng mã lô, HSD
   và lượng còn theo dõi. Nếu lô đã xử lý hết hoặc đã rời nhóm sau khi hẹn,
   khi đóng chi tiết focus tới tiêu đề danh sách nguồn.

## Trang chủ online

- Sau phần nhận biết cửa hàng, ưu tiên “Việc trong ca” rồi đến “Công cụ cửa hàng”.
  Hiện tối đa ba lô đang theo dõi đã quá hạn, theo HSD sớm nhất và thứ tự ổn định
  của API. Dùng GET danh sách DATE với `phase=EXPIRED&sort=expiry&page=1&pageSize=3`
  và chỉ gọi khi discovery DATE cấp VIEW cho cửa hàng đang chọn. Theo contract,
  đây là danh sách lô hết HSD đang theo dõi, gồm cả lô đã hẹn. Lịch nhắc vẫn
  điều khiển hàng chờ riêng tại Thông báo. Số đếm lấy từ `totalItems`, ngày
  so sánh lấy từ `businessDate`, lượng và đơn vị lấy từ từng lô. Có lối xem
  toàn bộ lô hết hạn trong DATE theo đúng bộ lọc.
- Công cụ DATE theo VIEW của DATE, KPH theo VIEW/CREATE của KPH, “Báo cáo kỳ”
  theo REPORT của DATE, Tra hạn lùi là tiện ích. Hiện trạng thái đang kiểm quyền,
  đang tải dữ liệu, lỗi có thử lại, và rỗng khi server xác nhận. 401/403 che dữ
  liệu yêu cầu lỗi và dùng luồng xác minh phiên hiện có. Query theo actor/store
  và làm mới theo scope đã xác minh, ngày nghiệp vụ và khi quay lại sau thay đổi.
- Dùng registry, page kit, token và mẫu nút hiện có. Giữ navigation toàn cục như
  mốc so sánh. Trang chủ mock/Pilot tiếp tục theo thiết kế đang dùng. CTA duyệt
  phụ thuộc REVIEW từ server. Quyền EXPORT độc lập như policy candidate.

## Chi tiết và đường quay lại

- Dùng lại dialog và các thao tác của DATE. Home và Thông báo giữ ngữ cảnh
  danh sách khi mở dialog theo ID trong scope đã xác minh. Đóng, Escape và Back
  của trình duyệt đều đưa người dùng về nguồn. Focus tới dòng gốc còn hiển thị
  hoặc tiêu đề nhóm nếu dòng biến mất. Tại DATE, đóng chi tiết trả focus dòng gốc
  hoặc tiêu đề danh sách. Khi đổi cửa hàng hoặc actor, bỏ đích mở và focus cũ.
- Hiện mã lô (ghi “Chưa có mã lô” nếu thiếu), SKU, HSD với trạng thái đọc được,
  “Còn theo dõi” và “Đã xử lý” theo response. Ngày hiển thị dd/mm/yyyy và dùng
  ngày nghiệp vụ Asia/Ho_Chi_Minh do API cung cấp khi có. Thiếu NSX thì vẫn
  hiện HSD và quá hạn, với một giải thích cho các mốc phụ thuộc NSX. Giữ phần
  timeline khi đủ dữ liệu và các thao tác theo capability DATE/KPH hiện có.
- Sau tạo KPH hoặc hẹn thành công, cập nhật các danh sách đã mở từ server.
  Xử lý một phần giữ lô nếu còn trong tập, xử lý hết rời danh sách active.
  Mở lại cùng lô phải thấy lượng hiện hành. Giữ version, retry, audit, media
  và xử lý lỗi theo contract. Backend vẫn kiểm quyền ở mỗi request.

## Phân việc và cổng kiểm

| Phần | Writer và phạm vi | Bàn giao |
| --- | --- | --- |
| SHIFT01A | Agent Trang chủ. Files `store-online-home*` | Component online, query-scoping, trạng thái và test tập trung |
| SHIFT01B | Agent Chi tiết. `store-online-date*`, `store-date-workspace*`, `store-notifications*`, `store-online-notifications.tsx` | Thông tin lô, dialog dùng được trên nguồn khác, focus trong DATE, cập nhật query và test tập trung |
| SHIFT01C | Agent đối chiếu chỉ đọc. Main, REPORTON01 và local diff UI10 | Chốt các điểm cần quyết định khi tích hợp, vùng giao nhau và kiểm còn thiếu |
| SHIFT01 | Điều phối. Spec, wiring Store, CTA theo filter và kiểm Playwright | Candidate tổng hợp và thao tác thử cho owner |

Kiểm component cho quyền, hai lô cùng tên, trạng thái tải/rỗng/lỗi và đường về
khi lô còn hoặc rời danh sách. Playwright headless 390×844 và 1440×1024 kiểm
đúng lô, lượng, focus, overflow và đường lập phiếu bằng fixture tổng hợp. Owner
thử lại cùng kịch bản trên bản đối chiếu `7e4cbee:docs/qa/review01/doi-chieu.html` và
candidate. Ghi bấm nhầm, số lần quay lui, điểm cần nhắc và chọn đúng lô. Chủ
đích hiện tại là thử hai bề mặt trước khi quyết định có mở rộng shell hay không.

Phạm vi giao việc ở trên giữ quyết định tích hợp REVIEW/EXPORT, D01, UI10,
Report Back, Admin landing và rollout cho cổng riêng trong
`7e4cbee:docs/NEXT.md`. Nguồn hành vi là
[DATE](../../product/DATE_DURABLE_CONTRACT.md),
[Thông báo](../../product/STORE_NOTIFICATIONS_DESIGN.md),
[quyền KPH candidate](../../product/KPH_APPROVAL_SCOPE.md) và
[Điều hướng](../../product/STORE_NAVIGATION_DESIGN.md).

## Đối chiếu trước tích hợp

- `ff1eccb` đi tiếp từ `main@2d1536f`. Main đang cho REVIEW theo hierarchy.
  Candidate ghi quyết định owner 21/11 ở đầu ADR-0004 và áp REVIEW chỉ với
  membership STORE_MANAGER active đúng cửa hàng. EXPORT vẫn theo scope store,
  vùng active hoặc chuỗi. Cổng tích hợp cần thống nhất hướng dẫn, ADR, contract
  index và UI theo revision chọn. Dùng integration test
  `reviewRequiresExactStoreManagerWhileExportRetainsRegionalAndChainScope`,
  test downgrade, discovery theo scope và journey `check-chain01-store-admin.cjs`.
- D01 giữ phân trang API 1-based và filter/sort trước phân trang. Fresh candidate
  giữ lựa chọn khi tải thêm, chọn chung trong tập đã tải và cho chọn đủ một ngày
  theo filter với chuẩn giới hạn 500 phiếu. Đổi cửa hàng, loại phiếu, lọc hoặc
  sắp xếp đặt lại selection. Phần Verification của D01 và test Foundation trên
  entry cũ còn mô tả chọn trong một trang. Dùng kiểm Fresh đúng entry và sửa
  chỉ dẫn cũ tại cổng tích hợp.
- UI10 có 18 file sửa và 2 file mới trên cùng HEAD `ff1eccb`. Phần trùng trực
  tiếp là Store online app và test, cùng spec Playwright REPORTON01. Khi owner
  chọn nhận UI10, ghép theo từng luồng và kiểm tách phiên Store/Admin, thu hồi
  quyền ở request tiếp theo, focus khi quay lại form, draft khi scope đổi và
  vùng nút cuối màn hình.
- Vòng tích hợp cần kiểm cùng revision cho migration V9→V13, DATE ghi một phần
  và replay, nhắc bền vững, scope snapshot kỳ và hai journey KPH/DATE. Alpha,
  Delta, Beta, iPhone thật, Excel và restore theo môi trường đích còn chờ.

## Bàn giao candidate

- `npm run check:docs` và `git diff --check` đạt. Vitest Store mục tiêu 57/57
  gồm Home, DATE, Thông báo, phiên, KPH và app mock. Build Store online
  (`VITE_STORE_APP_MOCK=false VITE_STORE_APP_ONLINE=true npm --workspace @coopfood-kph/store-pwa run build`)
  đạt TypeScript và sinh service worker. Vite báo cảnh báo kích thước chunk.
- `E2E_SHIFT01=true E2E_REPORTON01=true E2E_APP_URL=http://127.0.0.1:4796 npm --prefix e2e test -- shift01-start-of-shift.spec.ts reporton01-date-reports.spec.ts --reporter=line --output=.local/test-output/shift01`
  đạt 4/4 trên Chromium headless 390×844 và 1440×1024. Kiểm bằng API và PostgreSQL
  fixture REVIEW01. Hai lượt truy theo mã chính xác, kiểm Đóng/Escape/Back và
  focus, đường lập/duyệt theo quyền, lối vào DATE với lọc HSD, báo cáo giữ bản
  chốt. Xem ảnh Home và dialog ở cả hai kích thước, kiểm tràn ngang theo DOM.
- GET chi tiết chưa có ngày nghiệp vụ. Dialog từ Home/Thông báo dùng đồng hồ
  Asia/Ho_Chi_Minh của Store. Danh sách dùng ngày nghiệp vụ API. Điều hướng
  toàn cục theo mốc đã duyệt, nên sidebar desktop vẫn có mục Báo cáo. Hẹn làm
  lô rời Thông báo được kiểm bằng component test. Full regression, iPhone thật
  và đánh giá của owner còn chờ.

### Lượt thử owner

Mở [Store online](http://127.0.0.1:4796/) với dữ liệu tổng hợp REVIEW01 và
[tài khoản mẫu](../admin03-store-membership/handoff.md). Dùng `manager.admin03`,
chọn cửa hàng 001. Tìm lô `SHIFT01-LOT-2` trong hai dòng “Sữa chua ca mẫu”,
đọc **2,5 kg**, mở đúng lô rồi chọn Đóng hoặc Back để về dòng đó. Hai lô tổng
hợp đặt HSD cố định để luôn có thể lặp thao tác trên cùng fixture. Thử tiếp lối
“Phiếu chờ duyệt”. Sau đó dùng `employee.admin03` để tìm “Lập phiếu KPH” và
mở màn chọn loại phiếu. So với phác thảo REVIEW01 và ghi điểm phải đoán hoặc
quay lui. Candidate chờ phản hồi về phạm vi hai bề mặt.

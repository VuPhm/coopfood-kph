# STORE05 · Đặc tả prototype

## Phạm vi và nguồn

Bản độc lập STORE05 trên `exp/store05-ux-rebuild`, base `d3d0202`. Đặc tả UX kế thừa từ STORE04. Nhân viên, cửa hàng trưởng, quản lý vùng và Chuỗi thao tác trong một phiên mẫu của cửa hàng Nguyễn Kiệm. Phiếu, ảnh, lịch sử tra và lựa chọn ở bộ nhớ phiên. Mở ứng dụng không cần đăng nhập. DATE và báo cáo là dữ liệu tổng hợp chỉ đọc. Store online, ghi lô, tạo bản chốt, camera thiết bị thật và rollout thuộc ca nghiệm thu riêng.

Tài liệu này là đầu vào UX. Dùng [contract Store](../../docs/product/STORE_APP_CONTRACTS.md), [quy tắc nghiệp vụ](../../docs/product/DOMAIN_RULES.md), [quyền duyệt](../../docs/product/KPH_APPROVAL_SCOPE.md) và fixture tổng hợp để quyết định ngữ nghĩa. Được dùng thư viện React/Vite/Lucide/Playwright hiện có, package quy tắc KPH và dữ liệu fixture từ main. Chỉ tái sử dụng helper dữ liệu/Excel đã được kiểm nếu toàn bộ đường import không có UI. Tự viết composition, điều hướng, giao diện và CSS. Không lấy JSX, CSS, theme, component, test trình bày hay asset từ prototype trước. Build kiểm import boundary. Theme thử là giao diện của entry này, không cần cơ chế nhiều theme.

## Apple HIG trên web

Dùng [skill apple-design](https://github.com/gotired/apple-design-skills/blob/main/SKILL.md) làm nguồn ưu tiên khi các tham chiếu thiết kế đưa ra lựa chọn khác nhau. Đọc phần [Web mapping](https://github.com/gotired/apple-design-skills/blob/main/references/web-mapping.md) và [Checklist](https://github.com/gotired/apple-design-skills/blob/main/references/checklist.md) trước khi xây và review. Quy tắc chuẩn từ [Apple Layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables), [Writing](https://developer.apple.com/design/human-interface-guidelines/writing), [Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets), [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility). [shadcn/ui Maia](https://ui.shadcn.com/docs/changelog/2025-12-shadcn-create) là mẫu nhìn cho control bo mềm và bề mặt nhẹ. Chuyển ngữ sang web bằng system-ui, bề mặt đặc sáng, nhóm có tiêu đề rõ, đường phân cách nhẹ, viền nhập liệu rõ, accent Co.op có vai trò và màu nghiệp vụ riêng. Vùng chạm tối thiểu 44 CSS px cho thao tác chính, chữ thường 4.5:1, focus rõ, dấu chọn và nhãn chữ hỗ trợ màu, responsive và tôn trọng reduced motion. Giữ density Store. Không nhập CSS/token mẫu, font/icon Apple, hiệu ứng Liquid Glass hoặc UI kit runtime.

Bộ logo chính thức dùng hai PNG nguyên bản từ Store PWA theo [Store App UI DNA](../../docs/product/STORE_APP_UI_DNA.md). Header xanh ở Trang đầu dùng bản dark chữ trắng. Header sáng trong các luồng thao tác dùng bản light chữ xanh. Mỗi header có một logo và tên cửa hàng.

## Trang đầu và bốn màn so

- **Trang đầu.** Header tên thương hiệu và cửa hàng mẫu. Hai công cụ Lập phiếu KPH và Tra hạn lùi ngang hàng, mỗi thẻ là một hành động. Nhóm DATE gồm Theo dõi lô DATE, Cần chú ý và Báo cáo kỳ DATE. Cả năm mục thấy trọn ở 390×844. Giữ mô tả nếu có thông tin giúp chọn, bỏ câu dẫn và CTA lặp. Desktop dùng chiều rộng đọc hợp lý, tránh kéo giãn bất tận.
- **Form có lỗi.** Bấm Xem lại phiếu khi phiếu trống. Hiện lỗi barcode và cách sửa ngay cạnh ô, focus vào đúng ô và thấy cả hai cùng lúc. Tương tự với tên khi nhập tay, số lượng, ảnh và NSX/HSD ở Tra hạn lùi. Tiêu đề, nhãn, thứ tự tab và nút không bị lỗi che khuất.
- **Danh sách đang chọn.** Vai Cửa hàng trưởng, TPCN, chọn một phiếu. Hiển thị số chọn, checkbox và nền nhẹ rõ ràng. Giữ nút lọc, nút xuất theo quyền, nhãn nghiệp vụ và lượng/ngày nhận diện được ở mobile. Không nhân đôi chip hoặc tiêu đề.
- **Chi tiết lô Bột ngũ cốc.** HSD và còn theo dõi 0,25 kg là thông tin đầu. Giữ Hết HSD, SKU 000042, lô 000007, thiếu NSX và lượng theo dõi/xử lý. Bảng dưới trên mobile và hộp thoại giữa desktop. Đóng hoặc Browser Back trả đúng dòng, cuộn và nhóm đã mở/thu gọn.

## Luồng thao tác trong phiên

- Mở màn tạo lịch sử Back/Forward. Từ form có nút Lịch sử phiếu và nút Tra hạn lùi sau phần xử lý. Tra nhanh mở trên bản đang lập. Đóng bằng nút Về phiếu đang lập hoặc Browser Back giữ giá trị, ảnh, cuộn và focus tại nút mở. Có lựa chọn nhập NSX+HSD, NSX+thời hạn, HSD+thời hạn, hiển thị hạn lùi/cảnh báo và lịch sử tra trong phiên. Ví dụ HSD 31/03/2026 và 1 tháng cho NSX 28/02/2026. HSD phải sau NSX.
- KPH có TPCN/TPTS với bộ giá trị/mặc định đúng quy tắc. Tra đúng barcode chỉ trả một hàng catalog. Mã lạ cho quét lại hoặc nhập tay, giữ chuỗi barcode và ghi NOT_FOUND. Có mã và ảnh mẫu, tệp ảnh cục bộ 1–3 theo thứ tự, xem/bỏ ảnh trước review. Ngày phát hiện là ngày Việt Nam chỉ đọc. Số lượng EA nguyên dương, kg số dương nhận dấu phẩy. Form nhóm Hàng hóa, Tình trạng và xử lý, Ảnh minh chứng. Xem lại có thể quay về phần cần sửa. Gửi tạo phiếu mẫu chờ duyệt trong lịch sử, tránh Back mở lại thao tác gửi cũ.
- **Lịch sử KPH.** Tab loại, nhóm theo ngày, lọc ngày/trạng thái, xem chi tiết/ảnh và quay về đúng trạng thái. Có giới hạn tải và tải thêm, giữ lựa chọn khi tải thêm hoặc đổi cách nhóm. Chế độ Chọn có chọn dòng, ngày và tập đã tải. Chỉ Cửa hàng trưởng mẫu duyệt hoặc không duyệt. Chỉ phiếu đã duyệt cùng loại có đủ điều kiện xuất, quyền xuất theo vai mẫu; dùng bộ tạo Excel đã kiểm và giữ cấu trúc nghiệp vụ. Danh sách và quyền chỉ minh họa.
- **DATE.** Theo dõi lô mở danh sách đang theo dõi. Cần chú ý nhóm Hết HSD, Đến hạn lùi, Cảnh báo và Đến lịch báo lại theo fixture và quy tắc; lô đã xử lý hết hay đã hẹn tương lai không nằm trong Cần chú ý. Hộp chi tiết đọc cùng dữ liệu từ hai nguồn. Báo cáo kỳ có bản chốt tuần/tháng, bản mới hơn trước, tháng DATE hiện tại chốt 17/11/2026 tổng 0,37525 kg. Báo cáo mở bản chi tiết chỉ đọc và trả focus khi đóng.

## Chấp nhận kỹ thuật

Chạy TypeScript, build và Playwright Chromium ở 390×844 và 1440×1024. Dùng dữ liệu tổng hợp và chụp bốn màn đã nêu. Kiểm Home không cuộn mới thấy DATE, lỗi thật nằm trong viewport, tra nhanh giữ bản nháp và ảnh, đóng DATE giữ trạng thái, chọn một phiếu và ghi nhận trạng thái rõ. Kiểm các lối vào đọc DATE/báo cáo và điều kiện quyền nếu triển khai duyệt/xuất. Nêu riêng phần chưa kiểm hoặc chưa dựng lại. Kiểm nguồn và đồ thị build để xác nhận bản mới không nhập UI hoặc CSS trước đó. Technical PASS và owner chọn giao diện là hai kết quả riêng.

### Chạy lại bản mẫu

Từ thư mục gốc sau khi cài dependency của workspace:

```sh
node node_modules/typescript/bin/tsc -p prototypes/store/tsconfig.json --noEmit
node node_modules/vite/bin/vite.js build --config prototypes/store/vite.config.ts --configLoader runner
node node_modules/vite/bin/vite.js preview --config prototypes/store/vite.config.ts --configLoader runner --host 127.0.0.1 --port 4250 --strictPort
```

Giữ preview mở và chạy `node prototypes/store/check-browser.cjs` trong terminal khác. Chromium dùng cấu hình của Playwright trong workspace. Đặt `STORE_EVIDENCE` trỏ đến thư mục ảnh để ghi ảnh PNG của các màn kiểm, hoặc `STORE_URL` để đổi địa chỉ preview. Ngày tham chiếu của bộ lô DATE mẫu là 05/12/2026 để các nhóm cảnh báo giữ ổn định khi so theme.

## Chi tiết luồng nghiệp vụ

Dựng hành vi theo các tiêu chí dưới đây bằng composition, CSS và fixture tổng hợp của STORE05. Ảnh và bản nháp mất khi tải lại trang. Camera chỉ kiểm trình duyệt mô phỏng, thiết bị thật thuộc nghiệm thu online.

### Lập và xem lại phiếu

- Chọn loại TPCN/TPTS với option hợp lệ, trường chi tiết tùy chọn khi chọn Khác và ghi chú tùy chọn. Enter trong ô mã thực hiện tra mã. Khi tra không thấy, cho quét lại hoặc xác nhận Nhập tay trước khi cho điền tên, giữ nguyên barcode kể cả số 0 đầu. Luồng quét mở camera theo thao tác người dùng, giải phóng camera khi đóng, có phản hồi khi từ chối và có mã mẫu để đi tiếp. Tái sử dụng thư viện quét workspace nếu cần, dùng lazy import.
- Ảnh từ tệp/camera/mẫu có thứ tự, tối đa 3. Bỏ ảnh thứ hai không đổi thứ tự hai ảnh còn. Xem ảnh dùng hộp có ảnh trước/sau và trả focus về nút mở. Lỗi thuộc hàng hóa, chi tiết Khác, lượng hoặc ảnh xuất hiện đủ trong vùng nhìn thấy. Tra nhanh và Back/Forward giữ tất cả dòng nhập, ghi chú, ảnh, cuộn và focus.
- Xem lại đủ thông tin phiếu với các lối sửa hàng hóa, xử lý và ảnh, quay về đúng trường. Gửi tạo duy nhất một phiếu mẫu, phản hồi gửi thành công và mở chi tiết đúng phiếu. Chi tiết cho thấy barcode, kết quả tra/nhập tay, ghi chú, thông tin hàng và ảnh theo thứ tự. Người dùng có thể đổi vai mẫu để kiểm duyệt, rồi trở lại lịch sử đúng loại. Back không mở lại thao tác Gửi cũ.

### Lịch sử, quyền và Excel

- Dùng tập hôm nay có **27 TPCN** gồm **9 đã duyệt, 18 chưa đủ điều kiện**, cùng các phiếu mẫu khác ngày để vượt trang. Bắt đầu 25. Đếm tổng theo tab, giữ tab ở tầm thao tác khi cuộn. Trang hoặc nhóm ghi rõ checkbox chọn toàn bộ tập đã tải hoặc đủ số phiếu của ngày trong điều kiện lọc, kể cả khi ngày thu gọn và có phiếu chưa tải.
- Chọn đủ ngày hiển thị 27, trong đó 2 chưa hiển thị. Thu/mở ngày không làm mất chọn. Đổi cách nhóm hoặc tải thêm giữ chọn. Tải thêm đưa focus đến dòng đầu mới hiển thị. Lọc/sort/đổi tab/đổi vai xóa chọn theo điều kiện mới. Nhãn dài xuống dòng trên mobile. Thao tác tại vùng nhãn không mở phiếu.
- Lọc theo khoảng ngày Việt Nam bao gồm hai đầu, có Hôm nay và lối xóa lọc, báo lỗi ngày sai và ngày kết thúc trước ngày bắt đầu. Cho trạng thái, trường sắp xếp và hướng. Áp dụng lọc/sort trước phân trang. Đóng chi tiết/ảnh giữ bộ lọc, dòng, cuộn và focus. Khi duyệt khiến phiếu rời bộ lọc, trả focus tới một thao tác lịch sử dùng được.
- Nhân viên xem phiếu. Chỉ cửa hàng trưởng mẫu có nút Duyệt và Không duyệt cho phiếu chờ. Vai vùng/chuỗi có quyền xuất mẫu và chỉ đọc kết quả duyệt. Xuất chọn cùng loại chỉ đưa phiếu đã duyệt, thông báo riêng số bỏ qua, tải .xlsx thật. Dữ liệu tích hợp export giữ snapshot, ghi chú, ảnh và người duyệt theo contract.

### Tra hạn lùi

- Ba chế độ trên cùng một công cụ, hỗ trợ gõ dd/mm/yyyy và mở bộ chọn ngày native. Hiện lỗi ngay cạnh ô với ngày đầy đủ sai, thời hạn bằng 0 và HSD không sau NSX. Tự tính khi đã nhập hợp lệ, kết quả đuổi theo đầu vào, gồm NSX/HSD, tổng ngày, mốc cảnh báo/hạn lùi và ngày còn/quá. Dưới 10 ngày ghi không có mốc cảnh báo. Kiểm các mốc 9/10 ngày và quy tắc cuối tháng. Kết quả cạnh ô nhập trên desktop, theo thứ tự nhập rồi kết quả trên mobile.
- Lịch sử trong phiên cho **Tra lại** để phục hồi chế độ, đầu vào, đơn vị và kết quả. Trên mobile, nút Về phiếu đang lập có thể bấm ngay cả khi đã có kết quả. Browser Back và Forward từ Home và KPH đóng/mở đúng lớp, giữ ngữ cảnh nguồn.

### DATE đọc và báo cáo

- Danh sách chứa đủ tình huống lô đã quá hạn, hạn lùi, cảnh báo, an toàn, tới lịch và hẹn tương lai. Chi tiết ghi HSD, NSX hoặc thiếu NSX, lượng đã theo dõi, xử lý, còn lại, mã SKU/lô, và mốc tính được nếu đủ ngày. Dữ liệu mẫu giữ Bột ngũ cốc HSD 04/12/2026, còn 0,25 kg, SKU 000042, lô 000007. Có thể xác minh lô còn an toàn Gạo lứt đóng gói với 6 kg và mốc hạn lùi. Lô xử lý hết không nằm trong danh sách.
- Cần chú ý ưu tiên một nhóm cho mỗi lô. Nhóm Đến lịch báo lại không nhân đôi lô sang nhóm phase, lô hẹn tương lai bị loại khỏi thông báo, phần trăm HSD chỉ hiện khi đủ dữ liệu ngày. Nhóm thu/mở dùng bàn phím. Đóng/Back/Forward giữ nhóm, cuộn và đúng dòng nguồn.
- Báo cáo tháng mới hơn báo cáo tuần, giữ kỳ, ngày chốt, cửa hàng, mã lô và tổng theo đơn vị. Tháng 17/11 tổng 0,37525 kg, tuần 15/11 tổng 6 EA và 2,5 kg. Xem chi tiết chỉ có đóng, Escape/nút đóng trả focus và vị trí đúng dòng. Ghi thay đổi DATE, hẹn thật và tạo bản chốt thật thuộc nghiệm thu online.

## Giao diện STORE05

- Trang đầu hiển thị số lô đang theo dõi, số lô cần xem và số kỳ đã chốt theo dữ liệu mẫu. Cần chú ý đặt trạng thái ở đầu nhóm. Chi tiết lô đặt HSD và lượng còn theo dõi cạnh nhau. Báo cáo đưa tổng lượng lên đầu và Tra hạn lùi ưu tiên ngày hạn lùi.
- Form KPH dùng bộ chọn hai loại phiếu và ba nhóm Hàng hóa, Tình trạng và xử lý, Ảnh minh chứng. Ngày phát hiện ở đầu form. Mobile giữ nút Xem lại trong tầm tay. Lỗi tra mã rỗng hiện ở mã vạch. Xem ảnh từ bản xem lại hoặc chi tiết nằm trong cùng hộp thoại, Escape trả về đúng ảnh đã mở.
- Lịch sử giữ loại phiếu, Lọc và Chọn trên cùng thanh khi đủ rộng. Xuất Excel và số phiếu đã chọn nằm ở thanh dưới trong chế độ Chọn. Xóa lọc trong hộp lọc. Ngày xuất hiện ở đầu nhóm hoặc trên từng dòng khi bỏ nhóm. Chế độ Chọn phân biệt tập đã tải với cả ngày.

## Rà luồng mobile

- Khung màn hình chừa safe area ở hai bên và đáy. Hộp thoại có tiêu đề, vùng cuộn và thanh thao tác riêng. Gửi phiếu, Duyệt và Về phiếu đang lập luôn nằm ngoài vùng cuộn. Xem ảnh dùng một lối về phiếu, thanh ảnh giữ số thứ tự và nút trước/sau.
- Đóng hoặc dùng Back khi đang quét sẽ giải phóng camera. Nhóm ảnh có vùng xem riêng với nút bỏ ảnh. Hộp xác nhận xuất chỉ nêu số phiếu bị bỏ qua khi thực sự có phiếu bị loại.
- Luồng Playwright mobile tạo một phiếu nhập tay, bỏ ảnh giữa, xem hai ảnh còn lại, duyệt với vai cửa hàng trưởng và tải đúng phiếu đó. Workbook phải giữ mã vạch có số 0 đầu ở SKU/UPC, lượng 0,25 kg, ghi chú, người duyệt cột R và hai ảnh đúng thứ tự tại O/P. SKU từ danh mục được ưu tiên nếu phiếu có SKU.

## Rà luồng DATE trên mobile

- Ba màn Lô theo dõi, Cần chú ý và Báo cáo kỳ có cùng thanh điều hướng. Lô theo dõi có lối mở Tra hạn lùi. Đóng chi tiết hoặc dùng Back trả đúng dòng và giữ nhóm đang thu gọn.
- Dòng lô ưu tiên tên, mã lô, ngày và lượng còn theo dõi. SKU nằm trong chi tiết. Dòng đến lịch báo lại hiện cả ngày hẹn và trạng thái HSD. Mốc 05/12/2026 ghi rõ là ngày mẫu.
- Báo cáo tuần và tháng dùng cùng kiểu dòng với danh sách lô. Giữ tổng riêng theo đơn vị, ngày chốt, kỳ, cửa hàng và dữ liệu từng lô khi mở bản chốt.
- Ô ngày nhận dd/mm/yyyy, tám chữ số liên tiếp hoặc ngày từ bộ chọn native. Kết quả ghi rõ số ngày tương đối là đến HSD. Lịch sử tra được lưu ở phiên Store để kết quả vừa tính vẫn ghi lại khi người dùng rời màn ngay.

## Kiểm tương thích trình duyệt

- Dùng `node prototypes/store/check-browser.cjs` cho Chromium. Dùng `STORE_BROWSER=webkit node prototypes/store/check-browser.cjs` khi WebKit tương thích đã được cài.
- Trên máy macOS 14, lượt kiểm dùng Playwright 1.61.1 từ thư mục tạm qua `STORE_PLAYWRIGHT_MODULE` và `PLAYWRIGHT_BROWSERS_PATH`. Đây là cách chạy tương thích với WebKit build 2251 sau lỗi khởi tạo trang của bộ công cụ 1.62.0. [Báo cáo tương thích](https://github.com/microsoft/playwright/issues/42964).
- WebKit xác nhận lỗi mất focus sau khi đóng ảnh. Prototype ghi trực tiếp nút mở cho màn ảnh, camera, lọc và xuất. Bộ kiểm gồm quay về nút ảnh khi đóng, thoát camera bằng Back, lọc và xuất, luồng DATE và tải workbook đúng phiếu đã duyệt.
- Lượt kiểm trên iPhone thật cần URL demo truy cập được từ thiết bị. Thử camera và quyền OS, bàn phím khi nhập mã, mép màn hình và lưu file. Hai PNG dark/light đã so từng byte với bản chính thức.

## Áp màu Co.op Fresh

Dải xanh của Fresh Soft trước vòng dựng lại làm tham chiếu màu. HEADER02 dùng `#006B4B → #007A52` ở header Trang đầu và thẻ Lập phiếu KPH. Hành động chính dùng dải `#07825A → #00724E → #006746` và chữ trắng. Thanh đầu của màn thao tác và hộp thoại dùng sắc xanh rất nhạt. Danh sách và bề mặt nghiệp vụ dùng nền đặc. Logo dark đi với header xanh và logo light đi với header sáng. [Màu HEADER02 và nút Store](../../docs/product/STORE_APP_SURFACE_STYLE.md).

## Giữ vị trí khi phát sinh thao tác

- Hàng hóa có một ô danh mục cố định cho trạng thái chưa tra, tìm thấy, không tìm thấy và nhập tay. Xem chi tiết danh mục, nhập tên hoặc sửa tên dùng sheet và trả focus về nút mở. Hủy nhập tay giữ mã và trạng thái lần tra. Ghi chú và mô tả tùy chọn của Khác nằm chung một sheet.
- Camera có vùng xem cố định khi đang mở hoặc khi báo lỗi quyền. Khung xem ảnh, thanh chuyển ảnh và thanh phản hồi duyệt giữ vị trí khi đổi ảnh hoặc nhận kết quả.
- Luôn có ba vị trí ảnh và chỗ dành cho lỗi nhập liệu. Thêm/bỏ ảnh, xác nhận tên và lưu ghi chú không đẩy các nhóm dưới. Lỗi vẫn hiện ngay tại trường và focus đi tới phần cần sửa.
- Chế độ Chọn đặt checkbox trên cột chevron, trên hàng đếm phiếu đã tải và trên ô đếm của tiêu đề ngày. Nút xuất và số đã chọn nằm ở thanh đáy. Thu/mở nhóm và Hiển thị thêm thay đổi danh sách theo yêu cầu trực tiếp.
- Tra hạn lùi giữ cùng cấu trúc hai hàng giá trị đầu vào và khung kết quả. Nút Lịch sử tra mở một sheet khi xem độc lập, hoặc đổi sang trang lịch sử bên trong sheet Tra nhanh hiện tại. Tra lại đóng lịch sử, điền đầu vào và trả focus về Cách tra.
- Playwright đo mốc x/y/rộng/cao với dung sai 1 CSS px qua tra mã, nhập tay, lỗi, chọn Khác, ảnh, chế độ Chọn và đổi cách tra. Đo theo tọa độ tài liệu để thao tác cuộn đưa trường lỗi vào tầm nhìn vẫn được phép.

## Tiến độ và khoảng cách tới target

- **Technical PASS trên STORE05.** TypeScript, Vite và Playwright Chromium ở 390×844 và 1440×1024 đã qua. Kiểm có mở lại đúng dòng, vị trí cuộn của bản nháp, ảnh theo thứ tự, chọn đủ 27 phiếu và tải workbook đúng 9 phiếu đã duyệt. Bộ dùng chung có 19 kiểm thử đạt.
- Build đã kiểm 20 module nội bộ, gồm import động. Phép thử riêng với một import vào CSS của `packages/ui` bị từ chối. Gói ExcelJS khoảng 930 kB trước gzip và được nạp khi xuất.
- **Chờ owner duyệt giao diện.** Mở [preview Store](http://127.0.0.1:4250/), thử Lập phiếu KPH → Xem lại khi form trống và Cần chú ý → Bột ngũ cốc. Mong đợi thấy ngay lỗi cạnh mã vạch và thấy HSD, lượng còn theo dõi ở đầu chi tiết lô. Thiết bị thật, mở/in workbook trong Excel và tích hợp online thuộc các lượt nghiệm thu sau.

# Store · Đặc tả prototype

Checkpoint lưu đặc tả UX của STORE04. Các lệnh chạy thử bên dưới thuộc bản thử tại thời điểm đó. Prototype bàn giao nằm trên nhánh `exp/store05-ux-rebuild`.

## Phạm vi và nguồn

Bản thử STORE04 từ main d3d0202. Nhân viên, cửa hàng trưởng, quản lý vùng và Chuỗi thao tác trong một phiên mẫu của cửa hàng Nguyễn Kiệm. Phiếu, ảnh, lịch sử tra và lựa chọn ở bộ nhớ phiên. Mở ứng dụng không cần đăng nhập. DATE và báo cáo là dữ liệu tổng hợp chỉ đọc. Store online, ghi lô, tạo bản chốt, camera thiết bị thật và rollout thuộc ca nghiệm thu riêng.

Tài liệu này là đầu vào UX. Dùng [contract Store](../../docs/product/STORE_APP_CONTRACTS.md), [quy tắc nghiệp vụ](../../docs/product/DOMAIN_RULES.md), [quyền duyệt](../../docs/product/KPH_APPROVAL_SCOPE.md) và fixture tổng hợp để quyết định ngữ nghĩa. Được dùng thư viện React/Vite/Lucide/Playwright hiện có, package quy tắc KPH và dữ liệu fixture từ main. Chỉ tái sử dụng helper dữ liệu/Excel đã được kiểm nếu toàn bộ đường import không có UI. Tự viết composition, điều hướng, giao diện và CSS. Không lấy JSX, CSS, theme, component, test trình bày hay asset từ prototype trước. Build kiểm import boundary. Theme thử là giao diện của entry này, không cần cơ chế nhiều theme.

## Apple HIG trên web

Dùng [skill apple-design](https://github.com/gotired/apple-design-skills/blob/main/SKILL.md) làm hướng dẫn quy trình, đọc phần [Web mapping](https://github.com/gotired/apple-design-skills/blob/main/references/web-mapping.md) và [Checklist](https://github.com/gotired/apple-design-skills/blob/main/references/checklist.md) trước khi xây và review. Quy tắc chuẩn từ [Apple Layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables), [Writing](https://developer.apple.com/design/human-interface-guidelines/writing), [Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets), [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility). [shadcn/ui Maia](https://ui.shadcn.com/docs/changelog/2025-12-shadcn-create) là mẫu nhìn cho control bo mềm và bề mặt nhẹ. Chuyển ngữ sang web bằng system-ui, bề mặt đặc sáng, nhóm có tiêu đề rõ, đường phân cách nhẹ, viền nhập liệu rõ, accent Co.op có vai trò và màu nghiệp vụ riêng. Vùng chạm tối thiểu 44 CSS px cho thao tác chính, chữ thường 4.5:1, focus rõ, dấu chọn và nhãn chữ hỗ trợ màu, responsive và tôn trọng reduced motion. Giữ density Store. Không nhập CSS/token mẫu, font/icon Apple, hiệu ứng Liquid Glass hoặc UI kit runtime.

## Trang đầu và bốn màn so

- **Trang đầu.** Header tên thương hiệu và cửa hàng mẫu. Hai công cụ Lập phiếu KPH và Tra hạn lùi ngang hàng, mỗi thẻ là một hành động. Nhóm DATE gồm Theo dõi lô DATE, Cần chú ý và Báo cáo kỳ DATE. Cả năm mục thấy trọn ở 390×844. Giữ mô tả nếu có thông tin giúp chọn, bỏ câu dẫn và CTA lặp. Desktop dùng chiều rộng đọc hợp lý, tránh kéo giãn bất tận.
- **Form có lỗi.** Bấm Xem lại phiếu khi phiếu trống. Hiện lỗi barcode và cách sửa ngay cạnh ô, focus vào đúng ô và thấy cả hai cùng lúc. Tương tự với tên khi nhập tay, số lượng, ảnh và NSX/HSD ở Tra hạn lùi. Tiêu đề, nhãn, thứ tự tab và nút không bị lỗi che khuất.
- **Danh sách đang chọn.** Vai Cửa hàng trưởng, TPCN, chọn một phiếu. Hiển thị số chọn, checkbox và nền nhẹ rõ ràng. Giữ nút lọc, nút xuất theo quyền, nhãn nghiệp vụ và lượng/ngày nhận diện được ở mobile. Không nhân đôi chip hoặc tiêu đề.
- **Chi tiết lô Bột ngũ cốc.** HSD và còn theo dõi 0,25 kg là thông tin đầu. Giữ Hết HSD, SKU 000042, lô 000007, thiếu NSX và lượng theo dõi/xử lý. Bảng dưới trên mobile và hộp thoại giữa desktop. Đóng hoặc Browser Back trả đúng dòng, cuộn và nhóm đã mở/thu gọn.

## Luồng thao tác trong phiên

- Mở màn tạo lịch sử Back/Forward. Từ form có nút Lịch sử phiếu và nút Tra hạn lùi sau phần xử lý. Tra nhanh mở trên bản đang lập. Đóng bằng nút Về phiếu đang lập hoặc Browser Back giữ giá trị, ảnh, cuộn và focus tại nút mở. Có lựa chọn nhập NSX+HSD, NSX+thời hạn, HSD+thời hạn, hiển thị hạn lùi/cảnh báo và lịch sử tra trong phiên. Ví dụ HSD 31/03/2026 và 1 tháng cho NSX 28/02/2026. HSD phải sau NSX.
- KPH có TPCN/TPTS với bộ giá trị/mặc định đúng quy tắc. Tra đúng barcode chỉ trả một hàng catalog. Mã lạ cho quét lại hoặc nhập tay, giữ chuỗi barcode và ghi NOT_FOUND. Có mã và ảnh mẫu, tệp ảnh cục bộ 1–3 theo thứ tự, xem/bỏ ảnh trước review. Ngày phát hiện là ngày Việt Nam chỉ đọc. Số lượng EA nguyên dương, kg số dương nhận dấu phẩy. Form nhóm Hàng hóa, Tình trạng và xử lý, Ảnh minh chứng. Xem lại có thể quay về phần cần sửa. Gửi tạo phiếu mẫu chờ duyệt trong lịch sử, tránh Back mở lại thao tác gửi cũ.
- **Lịch sử KPH.** Tab loại, nhóm theo ngày, lọc ngày/trạng thái, xem chi tiết/ảnh và quay về đúng trạng thái. Có giới hạn tải và tải thêm, giữ lựa chọn khi tải thêm hoặc đổi cách nhóm. Chế độ Chọn có chọn dòng, ngày và tập đã tải. Chỉ Cửa hàng trưởng mẫu duyệt hoặc không duyệt. Chỉ phiếu đã duyệt cùng loại có đủ điều kiện xuất, quyền xuất theo vai mẫu; nếu hỗ trợ tải Excel, dùng bộ tạo Excel đã kiểm và giữ cấu trúc nghiệp vụ. Danh sách và quyền chỉ minh họa.
- **DATE.** Theo dõi lô mở danh sách đang theo dõi. Cần chú ý nhóm Hết HSD, Đến hạn lùi, Cảnh báo và Đến lịch báo lại theo fixture và quy tắc; lô đã xử lý hết hay đã hẹn tương lai không nằm trong Cần chú ý. Hộp chi tiết đọc cùng dữ liệu từ hai nguồn. Báo cáo kỳ có bản chốt tuần/tháng, bản mới hơn trước, tháng DATE hiện tại chốt 17/11/2026 tổng 0,37525 kg. Báo cáo mở bản chi tiết chỉ đọc và trả focus khi đóng.

## Chấp nhận kỹ thuật

Chạy TypeScript, build và Playwright Chromium ở 390×844 và 1440×1024. Dùng dữ liệu tổng hợp và chụp bốn màn đã nêu. Kiểm Home không cuộn mới thấy DATE, lỗi thật nằm trong viewport, tra nhanh giữ bản nháp và ảnh, đóng DATE giữ trạng thái, chọn một phiếu và ghi nhận trạng thái rõ. Kiểm các lối vào đọc DATE/báo cáo và điều kiện quyền nếu triển khai duyệt/xuất. Nêu riêng phần chưa kiểm hoặc chưa dựng lại. Kiểm nguồn và đồ thị build để xác nhận bản mới không nhập UI hoặc CSS trước đó. Technical PASS và owner chọn giao diện là hai kết quả riêng.

### Chạy lại bản mẫu

Từ thư mục gốc sau khi cài dependency của workspace:

```sh
node node_modules/typescript/bin/tsc -p prototypes/store/tsconfig.json --noEmit
node node_modules/vite/bin/vite.js build --config prototypes/store/vite.config.ts --configLoader runner
node node_modules/vite/bin/vite.js preview --config prototypes/store/vite.config.ts --configLoader runner --host 127.0.0.1 --port 4249 --strictPort
```

Giữ preview mở và chạy `node prototypes/store/check-browser.cjs` trong terminal khác. Chromium dùng cấu hình của Playwright trong workspace. Đặt `STORE_EVIDENCE` trỏ đến thư mục đã có để ghi tám ảnh PNG, hoặc `STORE_URL` để đổi địa chỉ preview. Ngày tham chiếu của bộ lô DATE mẫu là 05/12/2026 để các nhóm cảnh báo giữ ổn định khi so theme.

## Đạt mức hoàn thiện của STORE03

Đối chiếu đầu vào và kết quả nhìn thấy trên bản STORE03 trước khi thay giao diện. Dựng hành vi bằng composition/CSS STORE04 mới và fixture tổng hợp. Hai theme thử cũ, bố cục cũ và test cũ không thuộc phần chuyển giao. Ảnh và bản nháp mất khi tải lại trang. Camera chỉ kiểm trình duyệt mô phỏng, thiết bị thật thuộc nghiệm thu online.

### Lập và xem lại phiếu

- Chọn loại TPCN/TPTS với option hợp lệ, trường chi tiết tùy chọn khi chọn Khác và ghi chú tùy chọn. Enter trong ô mã thực hiện tra mã. Khi tra không thấy, cho quét lại hoặc xác nhận Nhập tay trước khi cho điền tên, giữ nguyên barcode kể cả số 0 đầu. Luồng quét mở camera theo thao tác người dùng, giải phóng camera khi đóng, có phản hồi khi từ chối và có mã mẫu để đi tiếp. Tái sử dụng thư viện quét workspace nếu cần, dùng lazy import.
- Ảnh từ tệp/camera/mẫu có thứ tự, tối đa 3. Bỏ ảnh thứ hai không đổi thứ tự hai ảnh còn. Xem ảnh dùng hộp có ảnh trước/sau và trả focus về nút mở. Lỗi thuộc hàng hóa, chi tiết Khác, lượng hoặc ảnh xuất hiện đủ trong vùng nhìn thấy. Tra nhanh và Back/Forward giữ tất cả dòng nhập, ghi chú, ảnh, cuộn và focus.
- Xem lại đủ thông tin phiếu với các lối sửa hàng hóa, xử lý và ảnh, quay về đúng trường. Gửi tạo duy nhất một phiếu mẫu, phản hồi gửi thành công và mở chi tiết đúng phiếu. Chi tiết cho thấy barcode, kết quả tra/nhập tay, ghi chú, thông tin hàng và ảnh theo thứ tự. Người dùng có thể đổi vai mẫu để kiểm duyệt, rồi trở lại lịch sử đúng loại. Back không mở lại thao tác Gửi cũ.

### Lịch sử, quyền và Excel

- Dùng tập hôm nay có **27 TPCN** gồm **9 đã duyệt, 18 chưa đủ điều kiện**, cùng các phiếu mẫu khác ngày để vượt trang. Bắt đầu 25. Đếm tổng theo tab, giữ tab ở tầm thao tác khi cuộn. Trang hoặc nhóm ghi rõ checkbox chọn toàn bộ tập đã tải hoặc đủ số phiếu của ngày trong điều kiện lọc, kể cả khi ngày thu gọn và có phiếu chưa tải.
- Chọn đủ ngày hiển thị 27, trong đó 2 chưa hiển thị. Thu/mở ngày không làm mất chọn. Đổi cách nhóm hoặc tải thêm giữ chọn. Tải thêm đưa focus đến dòng đầu mới hiển thị. Lọc/sort/đổi tab/đổi vai xóa chọn theo điều kiện mới. Nhãn nhiều trên mobile không đẩy cả trang tràn ngang và thao tác cuộn nhãn không mở phiếu.
- Lọc theo khoảng ngày Việt Nam bao gồm hai đầu, có Hôm nay và lối xóa lọc, báo lỗi ngày sai và ngày kết thúc trước ngày bắt đầu. Cho trạng thái, trường sắp xếp và hướng. Áp dụng lọc/sort trước phân trang. Đóng chi tiết/ảnh giữ bộ lọc, dòng, cuộn và focus. Khi duyệt khiến phiếu rời bộ lọc, trả focus tới một thao tác lịch sử dùng được.
- Nhân viên xem phiếu. Chỉ cửa hàng trưởng mẫu có nút Duyệt và Không duyệt cho phiếu chờ. Vai vùng/chuỗi có quyền xuất mẫu và chỉ đọc kết quả duyệt. Xuất chọn cùng loại chỉ đưa phiếu đã duyệt, thông báo riêng số bỏ qua, tải .xlsx thật. Dữ liệu tích hợp export giữ snapshot, ghi chú, ảnh và người duyệt theo contract.

### Tra hạn lùi

- Ba chế độ trên cùng một công cụ, hỗ trợ gõ dd/mm/yyyy và mở bộ chọn ngày native. Hiện lỗi ngay cạnh ô với ngày đầy đủ sai, thời hạn bằng 0 và HSD không sau NSX. Tự tính khi đã nhập hợp lệ, kết quả đuổi theo đầu vào, gồm NSX/HSD, tổng ngày, mốc cảnh báo/hạn lùi và ngày còn/quá. Dưới 10 ngày ghi không có mốc cảnh báo. Kiểm các mốc 9/10 ngày và quy tắc cuối tháng. Kết quả cạnh ô nhập trên desktop, theo thứ tự nhập rồi kết quả trên mobile.
- Lịch sử trong phiên cho **Tra lại** để phục hồi chế độ, đầu vào, đơn vị và kết quả. Trên mobile, nút Về phiếu đang lập có thể bấm ngay cả khi đã có kết quả. Browser Back và Forward từ Home và KPH đóng/mở đúng lớp, giữ ngữ cảnh nguồn.

### DATE đọc và báo cáo

- Danh sách chứa đủ tình huống lô đã quá hạn, hạn lùi, cảnh báo, an toàn, tới lịch và hẹn tương lai. Chi tiết ghi HSD, NSX hoặc thiếu NSX, lượng đã theo dõi, xử lý, còn lại, mã SKU/lô, và mốc tính được nếu đủ ngày. Dữ liệu mẫu giữ Bột ngũ cốc HSD 04/12/2026, còn 0,25 kg, SKU 000042, lô 000007. Có thể xác minh lô còn an toàn Gạo lứt đóng gói với 6 kg và mốc hạn lùi. Lô xử lý hết không nằm trong danh sách.
- Cần chú ý ưu tiên một nhóm cho mỗi lô. Nhóm Đến lịch báo lại không nhân đôi lô sang nhóm phase, lô hẹn tương lai bị loại khỏi thông báo, phần trăm HSD chỉ hiện khi đủ dữ liệu ngày. Nhóm thu/mở dùng bàn phím. Đóng/Back/Forward giữ nhóm, cuộn và đúng dòng nguồn.
- Báo cáo tháng mới hơn báo cáo tuần, giữ kỳ, ngày chốt, cửa hàng, mã lô và tổng theo đơn vị. Tháng 17/11 tổng 0,37525 kg, tuần 15/11 tổng 6 EA và 2,5 kg. Xem chi tiết chỉ có đóng, Escape/nút đóng trả focus và vị trí đúng dòng. Ghi thay đổi DATE, hẹn thật và tạo bản chốt thật thuộc nghiệm thu online.

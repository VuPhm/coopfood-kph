# Trạng thái hiện tại

SHIP01 chốt UX01 `1636386` làm mốc bàn giao vào `main`. Store PWA và Admin Web
dùng cùng backend ADMIN05 và schema V15. Kiểm kỹ thuật dùng dữ liệu tổng hợp.
[Hồ sơ nghiệm thu và bàn giao](delivery/ship01-ux01-handoff.md).

UX01 trên nhánh `store-app/ux01-delivery` dùng ADMIN05 `94eda30` làm baseline.
Store ưu tiên việc đầu ca theo vai, đưa HSD và lượng còn theo dõi lên đầu
chi tiết lô DATE. Admin Tổng quan mở các tác vụ qua API theo quyền và hiển
thị quyền hiện có của tài khoản trước khi cấp/thu hồi.
[Spec và cách thử UX01](delivery/ux01-delivery/spec.md).

ADMIN05 trên nhánh `store-app/admin05-delegated-roles` nối READY01 `7185fef`.
`CHAIN_ADMIN` là cấp toàn quyền Admin Web. Một tài khoản có thể được cấp
riêng nhánh Catalog, Hồ sơ cửa hàng hoặc cả hai. Quyền theo vùng và quy tắc
duyệt KPH tiếp tục theo scope hiện hành.
[Spec và cách thử ADMIN05](delivery/admin05-delegated-roles/spec.md).

READY01 trên nhánh `store-app/ready01-ux-baseline` nối ADMIN04 `c4b8b80`.
Candidate có lệnh local khởi tạo và khôi phục quản trị chuỗi theo P01, cùng
luồng xuất bản catalog từ batch CSV hợp lệ trong Admin. Xuất bản yêu cầu
chọn NCC chính cho SKU có nhiều NCC và xác nhận thay toàn bộ danh mục. Store
tra catalog hiện hành, phiếu KPH đã lưu giữ snapshot. Chờ owner nghiệm thu
nghiệp vụ và chốt bàn giao môi trường đích.
[Spec và cách thử READY01](delivery/ready01-ux-baseline/spec.md).

ADMIN04 trên nhánh `store-app/admin04-complete-administration` nối candidate
FUNC01 `abc9e52`. Admin có tạo/sửa/kích hoạt cửa hàng, tạo/sửa/khóa/mở lại
tài khoản, cấp lại mật khẩu tạm và quản lý quyền cửa hàng/vùng/toàn chuỗi.
Ngừng hoạt động cửa hàng dùng lịch P03. Mật khẩu tạm vào phiên giới hạn.
[Spec và kết quả kỹ thuật ADMIN04](delivery/admin04-complete-administration/spec.md).

Candidate local FUNC01 xuất phát từ SHIFT01 `4b81461`, trên nhánh
`store-app/func01-functional-handoff`. Store và Admin cùng dùng backend build
từ source và PostgreSQL fixture V13. KPH, DATE, Thông báo và Báo cáo kỳ là các
luồng online của candidate. [Kiểm tính năng và bàn giao](delivery/func01-functional-handoff/handoff.md).

Checkpoint 22/11/2026 ở `store-app/ui09-restored-baseline` đã gom hai dòng
công việc cùng xuất phát từ `main` local `2d1536f`.

| Nguồn | Phần giữ trên candidate |
| --- | --- |
| Fresh R5/R6 và desktop, qua `82191c2` | Danh sách compact KPH/DATE, thao tác tài khoản, form đăng nhập, token Admin và khung desktop chung. |
| KPHQA01 và DATEUI01, qua `92dba87` | Wordmark, phản hồi khi gửi lỗi, giữ khung khi xác minh quyền, tải thêm giữ chọn, chọn đủ ngày vượt một trang và workspace quản lý DATE. |
| CHAIN01 và STOREUI01, qua `8c3fae9` | Giám sát KPH bốn vai, điều hướng Store ổn định, thêm và xem lô DATE trong phiên của đúng tài khoản và cửa hàng. |

## KPH

Owner đã nghiệm thu KPHON03–04 và cho tiếp sau vòng UI local ngày 17/11. Ngày 21/11 owner đổi quyền duyệt và xác nhận lại ngày 22/11. Chỉ cửa hàng trưởng có membership active tại cửa hàng của phiếu được duyệt. Quản lý vùng/chuỗi theo dõi trong phạm vi và có quyền xuất độc lập. Backend kiểm quyền ở từng request. [Nghiệm thu KPHQA01](delivery/kphqa01-final-acceptance.md) · [Quyền CHAIN01](product/KPH_APPROVAL_SCOPE.md) · [Lịch sử và lựa chọn](product/HISTORY_PAGING_CONTRACT.md).

## DATE

Candidate DATEON04 trên `store-app/dateon04-shared-reminders` lấy base DATEON03
`148a498`. Ba mốc DATE online lõi đã đạt kiểm kỹ thuật. DATEON02 lưu, đọc, sửa
lô và gợi ý SKU/tên hàng theo từng cửa hàng. DATEON03 xử lý từng phần qua KPH,
giữ lượng và lịch sử. DATEON04 lưu lịch nhắc 1/7 ngày dùng chung cửa hàng,
hiển thị lại trong Cần chú ý từ ngày hẹn theo giờ Việt Nam. Store local dùng
backend thật với fixture nâng từ V11 lên V12.
[DATEON02](delivery/dateon02-durable-lots.md) · [DATEON03](delivery/dateon03-partial-kph.md) ·
[DATEON04](delivery/dateon04-shared-reminders.md) · [Contract DATE](product/DATE_DURABLE_CONTRACT.md).

Nghiệm thu owner trên candidate còn chờ.

## Thông báo

Candidate NOTIFON01 trên `store-app/notifon01-date-notices` lấy base DATEON04
`8a97a1f`. Thông báo đọc lô DATE theo cửa hàng, nhóm theo HSD và lịch đã hẹn,
mở đúng chi tiết lô theo ID. Thứ tự nhóm được áp dụng trước phân trang.
Đã kiểm mobile và desktop với backend V12 thật. Báo cáo kỳ dùng dữ liệu DATE
là mốc tiếp theo. [Evidence NOTIFON01](delivery/notifon01-date-notices.md).

[Xác minh UI09](delivery/ui09-restored-baseline.md) · [Bước kế tiếp](NEXT.md). Nghiệm thu thiết bị thật, camera/quyền hệ điều hành và rollout vẫn đang chờ. Nhánh Pages và tag bảo tồn theo [baseline](STORE_APP_BASELINE.md).

## Báo cáo kỳ

Trên nhánh REPORTON01, Store đọc lô DATE thật và lưu bản chốt tuần/tháng vào PostgreSQL V13. Lịch sử theo cửa hàng, lưu số lượng chính xác đến từng đơn vị và ngày chốt theo giờ Việt Nam. DATE lõi đạt 3/3 mốc kỹ thuật, Thông báo và Báo cáo đạt 2/2 mốc tiếp theo. Nghiệm thu chung Alpha/Delta/Beta và thiết bị thật còn chờ. [Bàn giao REPORTON01](delivery/reporton01-date-snapshots.md).

# Công việc kế tiếp

Owner ưu tiên hoàn thiện nghiệp vụ Admin trước tối ưu UI/UX.
[ADMIN05, phân quyền theo nhiệm vụ](delivery/admin05-delegated-roles/spec.md)
nối [READY01](delivery/ready01-ux-baseline/spec.md),
[ADMIN04](delivery/admin04-complete-administration/spec.md) và
[FUNC01](delivery/func01-functional-handoff/handoff.md).

1. Owner thử Admin trên ADMIN05. Xác nhận cấp toàn quyền và chọn hai nhánh
   Catalog, Hồ sơ cửa hàng. Các nhánh quyền tiếp theo bổ sung khi owner chốt.
   Duyệt quy tắc xuất bản một batch đầy đủ và cách chọn NCC chính.
   Đối chiếu [runbook](delivery/ops03-admin-recovery/runbook.md) để bàn giao
   người thực thi và quản lý secret cho khởi tạo/khôi phục.
2. Dùng candidate đã nghiệm thu làm mốc tối ưu UI/UX cho Store PWA và Admin Web.
   Ưu tiên các luồng người dùng thao tác trực tiếp đã có dữ liệu online.
3. Chốt revision tích hợp, kiểm Alpha/Delta/Beta trên môi trường đích và thiết bị
   thật. Diễn tập restore PostgreSQL cùng ảnh private và chốt profile/storage/
   retention. Pages cutover là bước triển khai riêng.

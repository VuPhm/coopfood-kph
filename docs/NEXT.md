# Công việc kế tiếp

[UX01, spec và cách thử](delivery/ux01-delivery/spec.md) dùng
[ADMIN05](delivery/admin05-delegated-roles/spec.md) làm mốc. Hai ứng dụng
dùng cùng backend ADMIN05 trên fixture tổng hợp.

1. Owner thử UX01. Trên Store, xác định lô cùng tên bằng HSD và lượng còn
   theo dõi, mở rồi quay về. Trên Admin, dùng Tổng quan vào tác vụ theo vai
   và xem màn quyền hiện có. Ghi điểm phải đoán hoặc mất ngữ cảnh.
2. Kiểm cùng revision trên Alpha/Delta/Beta khi có môi trường. Thử camera,
   quyền OS, bàn phím, safe area và gián đoạn bản nháp trên iPhone. Mở workbook
   KPH bằng Excel thực. Bổ sung các nhánh quyền khi owner chốt.
3. Chốt môi trường đích và quy trình restore PostgreSQL cùng ảnh private,
   profile/storage/retention, quyền thực thi khôi phục quản trị và xác nhận
   quy tắc thay toàn bộ catalog. Pages cutover là bước triển khai riêng.

# Công việc kế tiếp

[SHIP01, nghiệm thu và bàn giao](delivery/ship01-ux01-handoff.md) chốt UX01
`1636386` làm mốc `main`.

1. **Tối ưu UI/UX.** Mở vòng tiếp theo từ `main`, ưu tiên các điểm người dùng
   phải đoán, thao tác lại hoặc mất ngữ cảnh trên Store PWA và Admin Web.
   Trên iPhone thật, thử camera, quyền OS, bàn phím, safe area và tiếp tục
   bản nháp. Mở file KPH bằng Microsoft Excel để xem bố cục và bản in.
2. **Demo gần production trước thí điểm.** Sau khi chốt vòng UI/UX, dựng
   môi trường demo riêng theo cấu hình dự kiến dùng, với tài khoản và dữ liệu
   tổng hợp. Chốt profile, TLS, nơi lưu và giữ ảnh private, người thực thi
   khôi phục quản trị, và cách sao lưu/khôi phục PostgreSQL cùng ảnh. Thử
   cùng revision các luồng Store và Admin, xác nhận quy tắc thay toàn bộ
   catalog và diễn tập quay lại trước khi mở thí điểm.
3. **Thí điểm.** Chọn phạm vi cửa hàng, tài khoản và tiêu chí dừng/thu hồi
   sau khi nghiệm thu demo. Áp dụng Alpha/Delta/Beta theo môi trường được
   chốt. Pages cutover là quyết định triển khai riêng.

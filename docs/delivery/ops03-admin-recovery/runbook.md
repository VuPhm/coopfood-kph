# OPS03 · Khởi tạo và khôi phục quản trị chuỗi

Thao tác chạy từ JAR của backend bằng Java 21. Chuẩn bị PostgreSQL đã chạy đủ
migration của cùng bản build. Kiểm tra tên DB và môi trường đích trước khi chạy.
Truyền chuỗi JDBC PostgreSQL qua `KPH_DATABASE_URL` và thông tin kết nối qua
`KPH_DATABASE_USERNAME` và `KPH_DATABASE_PASSWORD`. Dùng cấu hình kết nối đã
được cấp cho môi trường, giữ mật khẩu DB tách khỏi chuỗi JDBC.

## Khởi tạo lần đầu

```sh
java -jar backend/target/coopfood-kph-backend-0.1.0-SNAPSHOT.jar admin-bootstrap
```

Nhập username, tên hiển thị và mật khẩu tạm theo lời nhắc. Terminal ẩn mật khẩu
khi nhập. Nếu cấp dữ liệu qua stdin, truyền UTF-8 với đúng thứ tự trên, mỗi
trường một dòng. Giữ nguyên Unicode và khoảng trắng của mật khẩu tạm. Lấy mật
khẩu tạm từ nguồn secret phù hợp và giữ dữ liệu này ngoài command line, shell
history và log.

Mã thoát `0` và `ADMIN_BOOTSTRAPPED` xác nhận tài khoản active có
`CHAIN_ADMIN` và phải tự đổi mật khẩu. Tài khoản có quyền toàn chuỗi theo role
và danh sách store membership ban đầu rỗng. Nếu đã có lịch sử `CHAIN_ADMIN`,
lệnh trả `ADMIN_BOOTSTRAP_ALREADY_PERFORMED`.

## Khôi phục khi mất quản trị chuỗi

```sh
java -jar backend/target/coopfood-kph-backend-0.1.0-SNAPSHOT.jar admin-recover
```

Nhập username quản trị cũ và mật khẩu tạm mới. Thứ tự dòng stdin là username,
sau đó mật khẩu tạm. `ADMIN_RECOVERED` với mã thoát `0` xác nhận tài khoản được
mở lại, có `CHAIN_ADMIN` và phải tự đổi mật khẩu. Phiên cũ hết hiệu lực ở request
kế tiếp. Nếu còn active `CHAIN_ADMIN`, lệnh trả
`ADMIN_RECOVERY_ACTIVE_ADMIN_EXISTS`. Nếu target thiếu role hoặc audit chứng
minh lịch sử quản trị chuỗi, lệnh trả `ADMIN_RECOVERY_TARGET_NOT_FOUND`.

Sau khi nhận mật khẩu tạm theo quy trình vận hành, người quản trị đăng nhập,
đổi mật khẩu và đăng nhập lại. Có thể đối chiếu `ADMIN_BOOTSTRAPPED` hoặc
`ADMIN_RECOVERED` trong `audit_events` dựa trên target ID, thời điểm, actor null
và source `operator`. Cả hai lệnh dùng mã thoát `1` cho lỗi policy, trạng thái
DB hoặc kết nối và `2` cho sai cách gọi, cấu hình thiếu hoặc đầu vào thiếu.

## Bằng chứng kỹ thuật

Fixture PostgreSQL 18 và web backend cục bộ riêng dùng dữ liệu tổng hợp.

- `./backend/mvnw -q -o -f backend/pom.xml -DskipTests package` dùng Java 21,
  tạo JAR chạy được. Flyway áp dụng đủ 14 migration trước khi thử CLI.
- Hai tiến trình JAR bootstrap chạy đồng thời. Một lần khởi tạo thành công và
  một lần bị chặn. DB có đúng một `CHAIN_ADMIN` và không phát sinh membership.
- Recovery bị chặn khi chưa có lịch sử hoặc còn active admin. Sau khi mô phỏng
  mất role và active admin trong fixture, bootstrap tiếp tục bị chặn và recovery
  theo audit khôi phục đúng tài khoản, tăng credential version và ghi audit.
- Login qua HTTP dùng mật khẩu tạm chứa Unicode và khoảng trắng hai đầu. API
  Admin và KPH bị giới hạn cho đến khi đổi mật khẩu. Sau recovery, HTTP từ
  chối mật khẩu cũ và phiên cũ. Output CLI qua stdin và audit đều không chứa
  credential. Lần chạy JAR qua pseudo-terminal xác nhận mật khẩu không hiển thị
  trong transcript.
- `./backend/mvnw -q -o -f backend/pom.xml -Dtest=IdentityServiceTest,IdentitySecurityHttpTest,ArchitectureTest test`
  chạy 15 test thành công và biên dịch test PostgreSQL bổ sung. Môi trường cục
  bộ thiếu Docker cho Testcontainers. Drill trên PostgreSQL cục bộ dùng JAR và
  HTTP để kiểm các hành vi end-to-end ở trên.

Kiểm tra trên môi trường đích và bàn giao quyền thực thi, quản lý secret và
chuyển mật khẩu tạm còn chờ owner rollout theo P01.

import { Boxes, CalendarClock, ChevronRight, ClipboardList, Store, UserRoundCog, Users } from "lucide-react";

import type { AdminWorkspace, AdminWorkspaceAccess } from "./admin-shell";

const tasks = [
  { workspace: "kph", label: "Xem phiếu KPH", icon: ClipboardList, description: "Lọc phiếu theo cửa hàng, ngày và trạng thái duyệt." },
  { workspace: "stores", label: "Mở hồ sơ cửa hàng", icon: Store, description: "Xem và cập nhật hồ sơ cửa hàng trong phạm vi được cấp." },
  { workspace: "identity", label: "Quản lý tài khoản", icon: Users, description: "Thêm tài khoản, cấp quyền quản trị hoặc cấp lại mật khẩu tạm." },
  { workspace: "memberships", label: "Quản lý quyền cửa hàng", icon: UserRoundCog, description: "Gán hoặc thu hồi quyền làm việc tại từng cửa hàng." },
  { workspace: "catalog", label: "Mở Catalog", icon: Boxes, description: "Kiểm tra tệp CSV, xem trước và xuất bản danh mục." },
  { workspace: "lifecycle", label: "Xem lịch ngừng hoạt động", icon: CalendarClock, description: "Đặt lịch và xử lý lịch ngừng hoạt động đã đến hạn." },
] as const;

export function AdminOverview({ access, scope, onNavigate }: {
  access: AdminWorkspaceAccess;
  scope: "checking" | "ready" | "unavailable";
  onNavigate(workspace: AdminWorkspace): void;
}) {
  const availableTasks = tasks.filter(task => access[task.workspace]);
  return <div className="admin-overview">
    <header className="admin-page-heading"><h1>Tổng quan vận hành</h1></header>
    <section aria-label="Tác vụ quản trị">
      {availableTasks.length ? <ul className="admin-task-grid">
        {availableTasks.map(({ workspace, label, description, icon: Icon }) => <li key={workspace}>
          <button type="button" className="admin-overview-task" data-priority={workspace === "kph" ? "primary" : undefined}
            aria-labelledby={`overview-task-${workspace}`} aria-describedby={`overview-detail-${workspace}`}
            onClick={() => onNavigate(workspace)}>
            <span className="admin-overview-task-icon"><Icon size={21} aria-hidden="true" /></span>
            <span className="admin-overview-task-copy">
              <strong id={`overview-task-${workspace}`}>{label}</strong>
              <span id={`overview-detail-${workspace}`}>{description}</span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </li>)}
      </ul> : <p className="admin-overview-empty" role="status">
        {scope === "checking" ? "Đang xác minh phạm vi quản trị…" :
          scope === "unavailable" ? "Chưa xác minh được các tác vụ quản trị." :
          "Tài khoản này chưa có tác vụ quản trị được cấp."}
      </p>}
    </section>
  </div>;
}

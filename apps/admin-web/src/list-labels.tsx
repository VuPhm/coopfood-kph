import { ListLabel, type ListLabelTone } from "@coopfood-kph/ui";
import { CalendarClock, CircleCheck, CircleMinus, Clock3, ShieldCheck, TriangleAlert, Upload, UserRoundCheck, UserRoundX, type LucideIcon } from "lucide-react";
import type { AdminGlobalRole, CatalogImportBatch, LifecycleSchedule } from "./lifecycle-admin";

type Presentation = { label: string; tone: ListLabelTone; icon: LucideIcon };
export function AdminListLabel({ category, presentation }: { category: string; presentation: Presentation }) {
  const { label, tone, icon: Icon } = presentation;
  return <ListLabel category={category} tone={tone} title={`${category}: ${label}`} icon={<Icon />}>{label}</ListLabel>;
}
export function userPresentation(active: boolean): Presentation {
  return active ? { label: "Đang hoạt động", tone: "success", icon: UserRoundCheck }
    : { label: "Đã vô hiệu hóa", tone: "neutral", icon: UserRoundX };
}
const roleLabels: Record<AdminGlobalRole, string> = {
  CHAIN_ADMIN: "Toàn quyền quản trị",
  CATALOG_ADMIN: "Quản trị catalog",
  STORE_ADMIN: "Hồ sơ cửa hàng",
};
export function rolePresentation(role: AdminGlobalRole): Presentation {
  return { label: roleLabels[role],
    tone: role === "CHAIN_ADMIN" ? "process" : "info", icon: ShieldCheck };
}
export function schedulePresentation(status: LifecycleSchedule["status"], due: boolean): Presentation {
  if (status === "SCHEDULED") return due ? { label: "Đến hạn", tone: "warning", icon: Clock3 }
    : { label: "Đang chờ", tone: "process", icon: CalendarClock };
  if (status === "EXECUTED") return { label: "Đã thực thi", tone: "success", icon: CircleCheck };
  return { label: "Đã hủy", tone: "neutral", icon: CircleMinus };
}
export function batchPresentation(status: CatalogImportBatch["status"]): Presentation {
  if (status === "VALIDATED") return { label: "Hợp lệ", tone: "success", icon: CircleCheck };
  if (status === "REJECTED") return { label: "Có lỗi", tone: "danger", icon: TriangleAlert };
  if (status === "PUBLISHED") return { label: "Đã xuất bản", tone: "info", icon: Upload };
  return { label: "Đang xử lý", tone: "process", icon: Clock3 };
}
export function rowPresentation(status: "VALID" | "WARNING" | "ERROR"): Presentation {
  if (status === "WARNING") return { label: "Cảnh báo", tone: "warning", icon: TriangleAlert };
  return status === "ERROR" ? { label: "Có lỗi", tone: "danger", icon: TriangleAlert }
    : { label: "Hợp lệ", tone: "success", icon: CircleCheck };
}

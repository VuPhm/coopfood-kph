import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Field, Input } from "@coopfood-kph/ui";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { AdminReasonField } from "./admin-reason-field";
import type { AdminGlobalRole, AdminUser, LifecycleAdminGateway } from "./lifecycle-admin";
import { AdminListLabel, rolePresentation } from "./list-labels";

export type UserAction = { kind: "create" } | { kind: "edit" | "reactivate" | "reset"; user: AdminUser };
type DialogProps = { gateway: LifecycleAdminGateway; onClose(): void; onError(error: unknown): void; onSaved(message: string): void };

export function ProvisionUserDialog({ action, gateway, onClose, onError, onSaved }: DialogProps & { action: UserAction }) {
  const user = action.kind === "create" ? undefined : action.user;
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const hasPassword = action.kind === "create" || action.kind === "reset";
  const title = { create: "Thêm tài khoản", edit: "Sửa tài khoản", reactivate: "Mở lại tài khoản", reset: "Cấp lại mật khẩu tạm" }[action.kind];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const temporaryPassword = String(new FormData(event.currentTarget).get("temporaryPassword") ?? "");
    setPending(true);
    setError("");
    try {
      switch (action.kind) {
        case "create":
          await gateway.createAdminUser({ username, displayName, temporaryPassword, reason });
          break;
        case "edit":
          await gateway.updateAdminUser(action.user.id, { displayName, reason });
          break;
        case "reactivate":
          await gateway.reactivateAdminUser(action.user.id, reason);
          break;
        case "reset":
          await gateway.resetAdminUserPassword(action.user.id, { temporaryPassword, reason });
          break;
      }
      onSaved(action.kind === "reset" ? "Đã cấp lại mật khẩu tạm. Các phiên trước đã hết hiệu lực."
        : action.kind === "reactivate" ? "Đã mở lại tài khoản." : "Đã lưu tài khoản.");
    } catch (failure) {
      onError(failure);
      setError(failure instanceof Error ? failure.message : "Không thể lưu tài khoản.");
    } finally {
      setPending(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent closeDisabled={pending}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>
        {user ? `${user.displayName} · ${user.username}` : "Tài khoản mới được tạo với danh sách quyền trống."}
        {hasPassword ? " Người dùng phải đổi mật khẩu tạm lúc đăng nhập lần đầu." : ""}
      </DialogDescription></DialogHeader>
      <form className="grid gap-4" onSubmit={event => void submit(event)}>
        {action.kind === "create" && <Field htmlFor="admin-user-username" label="Tên đăng nhập" required>
          <Input id="admin-user-username" autoComplete="off" required minLength={3} maxLength={64}
            value={username} disabled={pending} onChange={event => setUsername(event.target.value)} />
        </Field>}
        {(action.kind === "create" || action.kind === "edit") && <Field htmlFor="admin-user-name" label="Tên hiển thị" required>
          <Input id="admin-user-name" required maxLength={120}
            value={displayName} disabled={pending} onChange={event => setDisplayName(event.target.value)} />
        </Field>}
        {hasPassword && <Field htmlFor="admin-user-temporary-password" label="Mật khẩu tạm" hint="15–64 ký tự Unicode." required>
          <Input id="admin-user-temporary-password" name="temporaryPassword" type="password" autoComplete="new-password"
            required minLength={15} maxLength={128} disabled={pending} />
        </Field>}
        <AdminReasonField id="admin-user-reason" value={reason} disabled={pending} onChange={setReason} />
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>Quay lại</Button>
          <Button type="submit" disabled={pending}>{pending ? "Đang lưu…" : action.kind === "reactivate" ? "Xác nhận mở lại" : action.kind === "reset" ? "Xác nhận cấp lại" : "Lưu tài khoản"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

const taskRoles = ["CATALOG_ADMIN", "STORE_ADMIN"] as const satisfies AdminGlobalRole[];
const globalRoles = ["CHAIN_ADMIN", ...taskRoles] as const;

export function UserAccessDialog({ user, actorId, gateway, onClose, onError, onSaved }: DialogProps & {
  user: AdminUser;
  actorId: string;
}) {
  const [selection, setSelection] = useState("");
  const [reason, setReason] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const errorSummary = useRef<HTMLParagraphElement>(null);
  const regions = useQuery({ queryKey: ["admin-access-regions", actorId], queryFn: ({ signal }) => gateway.listAdminRegions(signal),
    retry: false, gcTime: 0 });
  const assignments = useQuery({ queryKey: ["admin-region-assignments", actorId, user.id],
    queryFn: ({ signal }) => gateway.listAdminRegionAssignments(user.id, signal), retry: false, gcTime: 0 });
  const activeAssignments = assignments.data?.filter(item => item.active) ?? [];
  const grantedTasks = taskRoles.filter(role => user.globalRoles.includes(role));
  const fullAccess = user.globalRoles.includes("CHAIN_ADMIN");
  const role = globalRoles.find(role => role === selection);
  const region = regions.data?.find(item => item.id === selection);
  const current = role ? user.globalRoles.includes(role)
    : !!region && activeAssignments.some(item => item.regionId === region.id);
  const protectedRole = user.id === actorId && role === "CHAIN_ADMIN";
  const ready = regions.isSuccess && assignments.isSuccess;
  const canSubmit = ready && !!(role || region) && !protectedRole && (current || (user.active && (role || region?.active)));
  const selectionName = role ? rolePresentation(role).label : region ? `Quản lý vùng ${region.code} · ${region.name}` : "";
  const mutation = useMutation({
    mutationFn: async () => {
      if (!canSubmit) return;
      const body = { active: !current, reason };
      if (role) await gateway.setAdminGlobalRole(user.id, role, body);
      else if (region) await gateway.setAdminRegionAssignment(user.id, region.id, body);
    },
    onError,
    onSuccess: () => onSaved(current ? "Đã thu hồi quyền." : "Đã cấp quyền."),
  });
  useEffect(() => {
    if (mutation.error) errorSummary.current?.focus();
  }, [mutation.error]);
  const pending = mutation.isPending;
  const renderRole = (role: AdminGlobalRole) => <option key={role} value={role}>
    {rolePresentation(role).label}{user.globalRoles.includes(role) ? " · Đã cấp" : ""}
  </option>;
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent closeDisabled={pending} className="admin-access-dialog" onOpenAutoFocus={event => {
      event.preventDefault();
      title.current?.focus({ preventScroll: true });
    }}>
      <DialogHeader>
        <DialogTitle ref={title} tabIndex={-1}>Quyền truy cập quản trị</DialogTitle>
        <DialogDescription className="break-words"><strong>{user.displayName}</strong> · <span>{user.username}</span></DialogDescription>
      </DialogHeader>
      <section className="min-w-0 rounded-2xl bg-surface-muted p-4" aria-labelledby="current-admin-access">
        <h3 className="mb-3 text-sm font-semibold" id="current-admin-access">Quyền hiện có</h3>
        <dl className="grid gap-3 text-sm">
          <div className="grid gap-1">
            <dt className="font-semibold">Toàn quyền</dt>
            <dd>{fullAccess ? <AdminListLabel category="Toàn chuỗi" presentation={rolePresentation("CHAIN_ADMIN")} />
              : <span className="text-ink-muted">Chưa được cấp</span>}</dd>
          </div>
          <div className="grid gap-1">
            <dt className="font-semibold">Theo nhiệm vụ</dt>
            <dd className="flex flex-wrap gap-2">
              {grantedTasks.length ? grantedTasks.map(grantedRole =>
                <AdminListLabel key={grantedRole} category="Theo nhiệm vụ" presentation={rolePresentation(grantedRole)} />)
                : <span className="text-ink-muted">Chưa được cấp riêng</span>}
            </dd>
          </div>
          <div className="grid gap-1">
            <dt className="font-semibold">Theo vùng</dt>
            <dd className="break-words text-ink-muted">
              {assignments.isSuccess ? activeAssignments.length ? <ul className="grid gap-1">
                {activeAssignments.map(assignment => <li key={assignment.regionId}>
                  {assignment.code} · {assignment.name}{assignment.regionActive ? "" : " (đã ngừng hoạt động)"}
                </li>)}
              </ul> : "Chưa được cấp" : assignments.isError ? "Chưa tải được quyền theo vùng" : "Đang tải…"}
            </dd>
          </div>
        </dl>
      </section>
      <form className="grid min-w-0 gap-4" aria-busy={pending} onSubmit={event => { event.preventDefault(); if (canSubmit && !pending) mutation.mutate(); }}>
        {!ready && !regions.isError && !assignments.isError && <p role="status">Đang tải quyền…</p>}
        {(regions.isError || assignments.isError) && <div role="alert">
          Không thể tải quyền. <Button type="button" variant="secondary" onClick={() => { void regions.refetch(); void assignments.refetch(); }}>Thử lại</Button>
        </div>}
        <Field htmlFor="admin-access-grant" label="Quyền quản trị" hint="Mỗi lần lưu thay đổi một quyền. Có thể cấp nhiều quyền theo nhiệm vụ." required>
          <select id="admin-access-grant" required className="min-h-11 min-w-0 w-full rounded-xl border border-surface-strong px-3"
            value={selection} disabled={pending || !ready} onChange={event => { setSelection(event.target.value); mutation.reset(); }}>
            <option value="">Chọn quyền</option>
            <optgroup label="Toàn quyền">
              {renderRole("CHAIN_ADMIN")}
            </optgroup>
            <optgroup label="Theo nhiệm vụ">
              {taskRoles.map(renderRole)}
            </optgroup>
            <optgroup label="Theo vùng">
              {regions.data?.filter(item => item.active || activeAssignments.some(entry => entry.regionId === item.id)).map(item =>
                <option key={item.id} value={item.id}>Quản lý vùng · {item.code} · {item.name}{activeAssignments.some(entry => entry.regionId === item.id) ? " · Đã cấp" : ""}</option>)}
            </optgroup>
          </select>
        </Field>
        {protectedRole && <p role="status">Bạn cần một quản trị viên toàn quyền khác để thu hồi quyền của mình.</p>}
        {canSubmit && <p role="status" className="text-sm font-semibold">Sẽ {current ? "thu hồi" : "cấp"} quyền {selectionName}.</p>}
        <AdminReasonField id="admin-access-reason" value={reason} disabled={pending} onChange={setReason} />
        {mutation.error instanceof Error && <p ref={errorSummary} tabIndex={-1} role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{mutation.error.message}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>Quay lại</Button>
          <Button type="submit" variant={current ? "danger" : "primary"} disabled={pending || !canSubmit}>{pending ? "Đang lưu…" : current ? "Thu hồi quyền" : "Cấp quyền"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Field, Input } from "@coopfood-kph/ui";
import { useState } from "react";
import { AdminReasonField } from "./admin-reason-field";
import type { AdminRegion, AdminStore, LifecycleAdminGateway } from "./lifecycle-admin";

export const storeDirectoryKey = ["admin-store-directory"] as const;
type StoreAction = { kind: "create" } | { kind: "edit" | "activate"; store: AdminStore };

export function StoreAdminWorkspace({ gateway, actorId, chain, canCreate, schedulingScope, membershipScope, onError, onSchedule, onMemberships, onChanged }: {
  gateway: LifecycleAdminGateway;
  actorId: string;
  chain: boolean;
  canCreate: boolean;
  schedulingScope: ReadonlySet<string>;
  membershipScope: ReadonlySet<string>;
  onError(error: unknown): void;
  onSchedule(storeId: string): void;
  onMemberships(): void;
  onChanged(): void;
}) {
  const client = useQueryClient();
  const [action, setAction] = useState<StoreAction>();
  const [notice, setNotice] = useState("");
  const stores = useQuery({ queryKey: [...storeDirectoryKey, actorId],
    queryFn: ({ signal }) => gateway.listAdminStores(signal), retry: false, gcTime: 0 });
  const regions = useQuery({ queryKey: ["admin-directory-regions", actorId],
    queryFn: ({ signal }) => gateway.listAdminRegions(signal), enabled: canCreate, retry: false, gcTime: 0 });
  const choices = regions.data?.filter(region => region.active) ?? [];

  return <div className="admin-workspace admin-business-workspace">
    <section className="rounded-3xl border border-surface-strong bg-white p-5 shadow-panel sm:p-6" aria-labelledby="admin-stores-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="admin-stores-heading" className="text-2xl font-black">Quản lý cửa hàng</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => { void stores.refetch(); if (canCreate) void regions.refetch(); }}>Tải lại cửa hàng</Button>
          {canCreate && <Button disabled={!regions.isSuccess || !choices.length} onClick={() => setAction({ kind: "create" })}>Thêm cửa hàng</Button>}
        </div>
      </div>
      {notice && <p role="status" className="mt-4">{notice}</p>}
      {stores.error instanceof Error && <p role="alert" className="mt-4">{stores.error.message}</p>}
      {regions.error instanceof Error && <p role="alert" className="mt-4">{regions.error.message}</p>}
      {stores.isPending && <p role="status" className="mt-4">Đang tải cửa hàng…</p>}
      {stores.isSuccess && !stores.data.length && <p className="mt-4">Chưa có cửa hàng trong phạm vi.</p>}
      {stores.isSuccess && <ul className="mt-4 divide-y divide-border">
        {stores.data.map(store => <li key={store.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 break-words">
            <h2 className="font-bold">{store.code} · {store.name}</h2>
            <p className="text-sm text-ink-muted">{store.region.name} · {store.active ? "Đang hoạt động" : "Ngừng hoạt động"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setAction({ kind: "edit", store })}>Sửa cửa hàng</Button>
            {store.active
              ? (chain || schedulingScope.has(store.id)) && <Button variant="secondary" onClick={() => onSchedule(store.id)}>Đặt lịch ngừng hoạt động</Button>
              : <>
                {store.region.active && (chain || membershipScope.has(store.id)) && <Button variant="secondary" onClick={onMemberships}>Gán quyền cửa hàng</Button>}
                <Button disabled={!store.region.active} onClick={() => setAction({ kind: "activate", store })}>Kích hoạt</Button>
              </>}
          </div>
        </li>)}
      </ul>}
    </section>
    {action && <StoreForm action={action} gateway={gateway} chain={chain} regions={choices}
      onClose={() => setAction(undefined)} onError={onError} onSaved={store => {
        setAction(undefined);
        setNotice(`Đã lưu cửa hàng ${store.code} · ${store.name}.`);
        void client.invalidateQueries({ queryKey: storeDirectoryKey });
        onChanged();
      }} />}
  </div>;
}

function StoreForm({ action, gateway, chain, regions, onClose, onError, onSaved }: {
  action: StoreAction;
  gateway: LifecycleAdminGateway;
  chain: boolean;
  regions: AdminRegion[];
  onClose(): void;
  onError(error: unknown): void;
  onSaved(store: AdminStore): void;
}) {
  const store = action.kind === "create" ? undefined : action.store;
  const [code, setCode] = useState(store?.code ?? "");
  const [name, setName] = useState(store?.name ?? "");
  const [regionId, setRegionId] = useState(store?.region.id ?? "");
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: () => {
      if (action.kind === "create") return gateway.createAdminStore({ code, name, regionId, reason });
      if (action.kind === "activate") return gateway.activateAdminStore(action.store.id, reason);
      const move = chain && regionId !== action.store.region.id ? { regionId } : {};
      return gateway.updateAdminStore(action.store.id, { name, reason, ...move });
    },
    onError,
    onSuccess: onSaved,
  });
  const title = action.kind === "create" ? "Thêm cửa hàng" : action.kind === "edit" ? "Sửa cửa hàng" : "Kích hoạt cửa hàng";
  const pending = mutation.isPending;
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent closeDisabled={pending}>
      <DialogHeader><DialogTitle>{title}</DialogTitle>
        <DialogDescription>{action.kind === "create"
          ? "Cửa hàng được tạo ở trạng thái ngừng hoạt động. Gán cửa hàng trưởng trước khi kích hoạt."
          : action.kind === "activate"
            ? "Cần vùng đang hoạt động và ít nhất một cửa hàng trưởng đang hoạt động."
            : `${store?.code} · ${store?.name}`}</DialogDescription></DialogHeader>
      <form className="grid gap-4" onSubmit={event => { event.preventDefault(); mutation.mutate(); }}>
        {action.kind !== "activate" && <>
          {action.kind === "create" && <Field htmlFor="admin-store-code" label="Mã cửa hàng" required>
            <Input id="admin-store-code" required maxLength={32} value={code} disabled={pending} onChange={event => setCode(event.target.value)} />
          </Field>}
          <Field htmlFor="admin-store-name" label="Tên cửa hàng" required>
            <Input id="admin-store-name" required maxLength={160} value={name} disabled={pending} onChange={event => setName(event.target.value)} />
          </Field>
          {(chain || action.kind === "create") && <Field htmlFor="admin-store-region" label="Vùng" required>
            <select id="admin-store-region" required value={regionId} disabled={pending}
              className="min-h-11 w-full rounded-xl border border-surface-strong px-3" onChange={event => setRegionId(event.target.value)}>
              <option value="">Chọn vùng</option>
              {store && !store.region.active && <option value={store.region.id}>{store.region.name} (ngừng hoạt động)</option>}
              {regions.map(region => <option key={region.id} value={region.id}>{region.code} · {region.name}</option>)}
            </select>
          </Field>}
        </>}
        {action.kind === "activate" && <p>{store?.code} · {store?.name}</p>}
        <AdminReasonField id="admin-store-reason" value={reason} disabled={pending} onChange={setReason} />
        {mutation.error instanceof Error && <p role="alert">{mutation.error.message}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>Quay lại</Button>
          <Button type="submit" disabled={pending}>{pending ? "Đang lưu…" : action.kind === "activate" ? "Xác nhận kích hoạt" : "Lưu cửa hàng"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

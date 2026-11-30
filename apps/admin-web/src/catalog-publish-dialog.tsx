import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Field } from "@coopfood-kph/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { AdminReasonField } from "./admin-reason-field";
import { AdminApiError, type CatalogImportBatch, type CatalogPublishReceipt, type CatalogPublishRequest, type LifecycleAdminGateway } from "./lifecycle-admin";

const choicesPerPage = 10;

export function CatalogPublishDialog({ actorId, batch, gateway, onClose, onError, onPublished }: {
  actorId: string;
  batch: CatalogImportBatch;
  gateway: LifecycleAdminGateway;
  onClose(refreshBatch: boolean): void;
  onError(error: unknown): void;
  onPublished(receipt: CatalogPublishReceipt): void;
}) {
  const [selections, setSelections] = useState(new Map<string, string>());
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [page, setPage] = useState(0);
  const errorSummary = useRef<HTMLParagraphElement>(null);
  const preview = useQuery({
    queryKey: ["catalog-publish-preview", actorId, batch.id],
    queryFn: ({ signal }) => gateway.getCatalogPublishPreview(batch.id, signal),
    // Updating the current version requires a new acknowledgement of the replacement.
    staleTime: Infinity,
    refetchOnMount: "always",
    gcTime: 0,
    retry: false,
  });
  const publish = useMutation({
    mutationFn: (body: CatalogPublishRequest) => gateway.publishCatalogImport(batch.id, body),
    gcTime: 0,
    retry: false,
  });
  useEffect(() => {
    if (preview.error) onError(preview.error);
  }, [preview.error, onError]);

  const currentPreview = preview.isSuccess ? preview.data : undefined;
  const choices = currentPreview?.choices ?? [];
  const primarySuppliers = useMemo(() => (currentPreview?.choices ?? []).flatMap(({ skuCode, suppliers }) => {
    const supplierCode = selections.get(skuCode);
    return supplierCode !== undefined && suppliers.some(supplier => supplier.code === supplierCode)
      ? [{ skuCode, supplierCode }]
      : [];
  }), [currentPreview, selections]);
  const pageCount = Math.max(1, Math.ceil(choices.length / choicesPerPage));
  const currentPage = Math.min(page, pageCount - 1);
  const start = currentPage * choicesPerPage;
  const visibleChoices = choices.slice(start, start + choicesPerPage);
  const mustRefresh = needsNewPreview(publish.error);
  const denied = publish.error instanceof AdminApiError && [401, 403, 404].includes(publish.error.status ?? 0);
  const disabled = preview.isFetching || publish.isPending || mustRefresh || denied;
  const trimmedReason = reason.trim();
  const canPublish = currentPreview && !disabled && confirmed && trimmedReason.length > 0 && primarySuppliers.length === choices.length;
  const error = preview.error ?? publish.error;
  useEffect(() => {
    if (error) errorSummary.current?.focus();
  }, [error]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canPublish) return;
    publish.mutate({ expectedCurrentVersionId: currentPreview.currentVersionId, primarySuppliers, reason: trimmedReason }, {
      onSuccess: onPublished,
      onError(error) {
        if (needsNewPreview(error)) setConfirmed(false);
        onError(error);
      },
    });
  }

  function refresh() {
    publish.reset();
    setConfirmed(false);
    void preview.refetch();
  }

  function close() {
    if (!publish.isPending) onClose(Boolean(error));
  }

  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent closeDisabled={publish.isPending}>
      <DialogHeader className="min-w-0 pr-10">
        <DialogTitle>Xuất bản catalog</DialogTitle>
        <DialogDescription>Batch <strong className="break-all">{batch.originalFilename}</strong> sẽ thay toàn bộ danh mục dùng để tra cứu tại cửa hàng.</DialogDescription>
      </DialogHeader>
      {preview.isFetching ? <p className="text-sm text-ink-muted" role="status">Đang tải bản xem trước…</p> : null}
      {error ? <p ref={errorSummary} tabIndex={-1} className="rounded-xl bg-danger-soft px-3 py-3 text-sm font-semibold text-danger" role="alert">{error.message}</p> : null}
      {(mustRefresh || preview.isError) && !preview.isFetching
        ? <Button type="button" variant="secondary" onClick={refresh}>Tải lại bản xem trước</Button>
        : null}
      {currentPreview && !denied ? <form className="grid min-w-0 gap-4" onSubmit={submit}>
        <dl className="grid gap-2 rounded-2xl bg-surface-muted p-4 text-sm">
          <div className="flex justify-between gap-3"><dt>Phiên bản hiện hành</dt><dd className="text-right font-semibold">{currentPreview.currentVersionNumber ?? "Chưa có phiên bản"}</dd></div>
          <div className="flex justify-between gap-3"><dt>SKU trong batch</dt><dd className="font-semibold">{currentPreview.skuCount}</dd></div>
          <div className="flex justify-between gap-3"><dt>UPC trong batch</dt><dd className="font-semibold">{currentPreview.barcodeCount}</dd></div>
          <div className="flex justify-between gap-3"><dt>NCC trong batch</dt><dd className="font-semibold">{currentPreview.supplierCount}</dd></div>
          <div className="flex justify-between gap-3"><dt>UPC hiện hành vắng trong batch</dt><dd className="font-semibold">{currentPreview.removedBarcodeCount}</dd></div>
        </dl>
        <p className="text-sm text-ink-muted">UPC vắng trong batch sẽ rời danh mục hiện hành. Phiên bản trước vẫn được lưu.</p>

        {choices.length > 0 ? <fieldset className="grid min-w-0 gap-3" disabled={disabled}>
          <legend className="mb-2 text-sm font-bold text-ink">Nhà cung cấp chính cho SKU có nhiều NCC</legend>
          <p className="text-sm text-ink-muted">Đã chọn {primarySuppliers.length} / {choices.length} SKU.</p>
          {visibleChoices.map(({ skuCode, productName, suppliers }, index) => {
            const id = `catalog-publish-supplier-${start + index}`;
            const chosen = selections.get(skuCode);
            return <Field key={skuCode} htmlFor={id} label={`NCC chính cho SKU ${skuCode}`} hint={productName} required className="min-w-0 break-words">
              <select id={id} required className="min-h-11 min-w-0 w-full rounded-xl border border-surface-strong bg-white px-3 py-2 text-sm"
                value={suppliers.some(supplier => supplier.code === chosen) ? chosen : ""}
                onChange={event => {
                  const value = event.target.value;
                  setSelections(previous => new Map(previous).set(skuCode, value));
                }}>
                <option value="">Chọn nhà cung cấp</option>
                {suppliers.map(supplier => <option key={supplier.code} value={supplier.code}>{supplier.code} · {supplier.name}</option>)}
              </select>
            </Field>;
          })}
          {pageCount > 1 ? <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Phân trang chọn NCC chính">
            <Button type="button" variant="secondary" disabled={disabled || currentPage === 0} onClick={() => setPage(currentPage - 1)}>Trang trước</Button>
            <span className="text-sm text-ink-muted">{currentPage + 1} / {pageCount}</span>
            <Button type="button" variant="secondary" disabled={disabled || currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Trang sau</Button>
          </nav> : null}
        </fieldset> : null}

        <AdminReasonField id="catalog-publish-reason" value={reason} disabled={disabled} onChange={setReason} />
        <label className="flex items-start gap-2 text-sm font-semibold">
          <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-brand" checked={confirmed} disabled={disabled}
            onChange={event => setConfirmed(event.target.checked)} />
          Tôi xác nhận dùng toàn bộ batch này làm danh mục hiện hành.
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" disabled={publish.isPending} onClick={close}>Hủy</Button>
          <Button type="submit" disabled={!canPublish}>{publish.isPending ? "Đang xuất bản…" : "Xác nhận xuất bản"}</Button>
        </div>
      </form> : null}
    </DialogContent>
  </Dialog>;
}

function needsNewPreview(error: unknown) {
  return error instanceof AdminApiError && (error.status === 409 || error.status === 422);
}

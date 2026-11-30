import { AdminListLabel, batchPresentation, rowPresentation } from "./list-labels";
import { Button, Field, ListItemMarker } from "@coopfood-kph/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, FileSearch, ListChecks, RefreshCw, Upload } from "lucide-react";
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";

import { CatalogPublishDialog } from "./catalog-publish-dialog";
import type { AdminSession, CatalogImportBatch, CatalogImportDetail, CatalogPublishReceipt, LifecycleAdminGateway } from "./lifecycle-admin";

const catalogKeys = {
  imports: ["catalog-imports"] as const,
  detail: ["catalog-import"] as const,
};

type CatalogWorkspaceProps = {
  gateway: LifecycleAdminGateway;
  session: AdminSession;
  onError(error: unknown): void;
};

export function CatalogWorkspace(props: CatalogWorkspaceProps) {
  return <ActorCatalogWorkspace key={props.session.user.id} {...props} />;
}

function ActorCatalogWorkspace({ gateway, session, onError }: CatalogWorkspaceProps) {
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [publishBatchId, setPublishBatchId] = useState<string | null>(null);
  const importListKey = [...catalogKeys.imports, session.user.id] as const;
  const importDetailsKey = [...catalogKeys.detail, session.user.id] as const;
  const imports = useQuery({
    queryKey: importListKey,
    queryFn: ({ signal }) => gateway.listCatalogImports(signal),
    retry: false,
  });
  const selected = selectedId ?? imports.data?.[0]?.id ?? null;
  const detail = useQuery({
    queryKey: [...importDetailsKey, selected, offset],
    queryFn: ({ signal }) => gateway.getCatalogImport(selected!, offset, signal),
    enabled: Boolean(selected),
    retry: false,
  });
  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Hãy chọn file CSV cần kiểm tra.");
      if (file.size > 5 * 1024 * 1024) throw new Error("File catalog không được vượt quá 5 MiB.");
      return gateway.uploadCatalogImport(file);
    },
    onError,
    async onSuccess(result) {
      setNotice(result.replayed
        ? `File này đã được kiểm tra trước đó; đang mở batch ${shortId(result.batch.id)}.`
        : result.batch.status === "VALIDATED"
          ? `Đã kiểm tra ${result.batch.rowCount} dòng, không có lỗi.`
          : `Đã kiểm tra ${result.batch.rowCount} dòng, có ${result.batch.errorRowCount} dòng lỗi.`);
      setSelectedId(result.batch.id);
      setOffset(0);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await queryClient.invalidateQueries({ queryKey: importListKey });
      await queryClient.invalidateQueries({ queryKey: importDetailsKey });
    },
  });

  useEffect(() => {
    if (imports.error) onError(imports.error);
    if (detail.error) onError(detail.error);
  }, [detail.error, imports.error, onError]);
  useEffect(() => {
    if (upload.error) errorSummary.current?.focus();
  }, [upload.error]);

  function submit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    upload.mutate();
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setNotice(null);
    upload.reset();
  }

  function reloadBatch(batchId: string) {
    void queryClient.invalidateQueries({ queryKey: importListKey });
    void queryClient.invalidateQueries({ queryKey: [...importDetailsKey, batchId] });
  }

  function markPublished(receipt: CatalogPublishReceipt) {
    const { batchId, versionNumber, replayed } = receipt;
    queryClient.setQueryData<CatalogImportBatch[]>(importListKey, batches => batches?.map(batch =>
      batch.id === batchId ? { ...batch, status: "PUBLISHED" } : batch));
    queryClient.setQueriesData<CatalogImportDetail>({ queryKey: [...importDetailsKey, batchId] }, batchDetail =>
      batchDetail && { ...batchDetail, batch: { ...batchDetail.batch, status: "PUBLISHED" } });
    setNotice(replayed ? `Batch đã được xuất bản ở phiên bản ${versionNumber}.` : `Đã xuất bản phiên bản ${versionNumber}.`);
    setPublishBatchId(null);
    reloadBatch(batchId);
  }

  const validatedBatch = detail.isSuccess && detail.data.batch.status === "VALIDATED" ? detail.data.batch : null;
  const loadError = imports.error instanceof Error ? imports.error.message : detail.error instanceof Error ? detail.error.message : null;
  return <div className="admin-workspace admin-business-workspace">
    <div className="admin-workspace-grid">
      <section className="self-start rounded-3xl border border-surface-strong bg-white p-5 shadow-panel sm:p-6" aria-labelledby="upload-heading">
        <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><Upload aria-hidden="true" /></span><div><h1 id="upload-heading" className="mt-1 text-2xl font-black tracking-tight">Kiểm tra catalog CSV</h1></div></div>
        <p className="mt-4 text-sm leading-6 text-ink-muted">File hợp lệ vẫn chưa được publish và không xuất hiện trong lookup cửa hàng.</p>
        <form className="mt-6 grid gap-4" onSubmit={submit}>
          <Field htmlFor="catalog-file" label="File UTF-8 CSV" hint="Tối đa 5 MiB / 50.000 dòng. Header: NCC, Tên NCC, UPC, SKU, Tên sản phẩm." required>
            <input ref={fileInput} id="catalog-file" type="file" accept=".csv,text/csv" onChange={chooseFile} disabled={upload.isPending} className="min-h-11 w-full rounded-xl border-2 border-surface-strong bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:font-bold file:text-brand" />
          </Field>
          {file ? <p className="rounded-xl bg-surface-muted px-3 py-2 text-sm"><strong className="block break-all">{file.name}</strong><span className="text-ink-muted">{formatBytes(file.size)}</span></p> : null}
          {upload.error instanceof Error ? <div ref={errorSummary} tabIndex={-1} className="rounded-xl bg-danger-soft px-3 py-3 text-sm font-semibold text-danger" role="alert"><p>Chưa thể kiểm tra file.</p><p className="mt-1 font-medium">{upload.error.message}</p></div> : null}
          <Button disabled={upload.isPending || !file} type="submit"><FileSearch aria-hidden="true" size={18} />{upload.isPending ? "Đang kiểm tra…" : "Tải lên và kiểm tra"}</Button>
        </form>
        <div className="mt-6 rounded-2xl border border-surface-strong bg-surface-muted p-4 text-sm leading-6 text-ink-muted"><strong className="text-ink">Tải lại tệp đã kiểm tra</strong><p>Tải lại cùng tệp sẽ mở kết quả cũ. Tệp khác tạo kết quả mới.</p></div>
      </section>

      <section className="min-w-0 rounded-3xl border border-surface-strong bg-white p-5 shadow-panel sm:p-6" aria-labelledby="imports-heading">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.14em] text-brand">50 batch gần nhất</p><h2 id="imports-heading" className="mt-1 text-2xl font-black tracking-tight">Kết quả kiểm tra</h2></div><Button aria-label="Tải lại lịch sử catalog" onClick={() => void imports.refetch()} size="icon" variant="secondary"><RefreshCw aria-hidden="true" size={18} /></Button></div>
        {notice ? <p className="mt-4 flex items-start gap-2 rounded-xl border border-brand/20 bg-brand-soft px-3 py-3 text-sm font-semibold text-brand" role="status"><CheckCircle2 className="mt-0.5 shrink-0" aria-hidden="true" size={17} />{notice}</p> : null}
        {loadError ? <p className="mt-4 rounded-xl bg-danger-soft px-3 py-3 text-sm font-semibold text-danger" role="alert">{loadError}</p> : null}
        {imports.isPending ? <p className="mt-6 text-sm text-ink-muted" role="status">Đang tải lịch sử…</p> : null}
        {!imports.isPending && imports.data?.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-border bg-surface-muted p-8 text-center"><ListChecks className="mx-auto text-brand" aria-hidden="true" /><p className="mt-3 font-black">Chưa có batch catalog</p><p className="mt-1 text-sm text-ink-muted">Chọn file CSV để tạo kết quả kiểm tra đầu tiên.</p></div> : null}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">{imports.data?.map((batch) => <BatchButton key={batch.id} batch={batch} selected={batch.id === selected} onClick={() => { setSelectedId(batch.id); setOffset(0); setPublishBatchId(null); }} />)}</div>

        {detail.data ? <div className="mt-8 border-t border-line pt-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.14em] text-brand">Batch {shortId(detail.data.batch.id)}</p><h3 className="mt-1 break-all text-xl font-black">{detail.data.batch.originalFilename}</h3><p className="mt-2 text-sm text-ink-muted">{detail.data.batch.validRowCount} hợp lệ · {detail.data.batch.errorRowCount} lỗi · {formatDateTime(detail.data.batch.createdAt)}</p></div><StatusTag status={detail.data.batch.status} /></div>
          {validatedBatch ? <Button className="mt-4" variant="secondary" onClick={() => { setNotice(null); setPublishBatchId(validatedBatch.id); }}>Xem trước xuất bản</Button> : null}
          <RowsTable rows={detail.data.rows} />
          {detail.data.rowTotal > detail.data.rowLimit ? <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Phân trang dòng catalog"><Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - detail.data!.rowLimit))}>Trang trước</Button><span className="text-sm font-semibold text-ink-muted">{offset + 1}–{Math.min(offset + detail.data.rowLimit, detail.data.rowTotal)} / {detail.data.rowTotal}</span><Button variant="secondary" disabled={offset + detail.data.rowLimit >= detail.data.rowTotal} onClick={() => setOffset(offset + detail.data!.rowLimit)}>Trang sau</Button></nav> : null}
        </div> : selected && detail.isPending ? <p className="mt-8 text-sm text-ink-muted" role="status">Đang tải chi tiết batch…</p> : null}
      </section>
    </div>
    {validatedBatch && publishBatchId === validatedBatch.id ? <CatalogPublishDialog key={validatedBatch.id}
      actorId={session.user.id} batch={validatedBatch} gateway={gateway} onError={onError} onPublished={markPublished}
      onClose={refreshBatch => {
        setPublishBatchId(null);
        if (refreshBatch) reloadBatch(validatedBatch.id);
      }} /> : null}
  </div>;
}

function BatchButton({ batch, selected, onClick }: { batch: CatalogImportBatch; selected: boolean; onClick(): void }) {
  return <button type="button" onClick={onClick} aria-pressed={selected} className={`ui-list-marker-card min-h-24 rounded-2xl border-2 p-4 text-left transition-colors ${selected ? "border-brand bg-brand-soft" : "border-surface-strong bg-surface-muted hover:border-brand/40"}`}><ListItemMarker variant="bar" tone={batchPresentation(batch.status).tone} /><span className="flex items-start justify-between gap-3"><strong className="min-w-0 break-all text-sm">{batch.originalFilename}</strong><StatusTag status={batch.status} /></span><span className="mt-3 block text-xs text-ink-muted">{batch.rowCount} dòng · {batch.errorRowCount} lỗi · {formatDateTime(batch.createdAt)}</span></button>;
}

function RowsTable({ rows }: { rows: Awaited<ReturnType<LifecycleAdminGateway["getCatalogImport"]>>["rows"] }) {
  if (rows.length === 0) return <p className="mt-6 rounded-2xl bg-brand-soft p-5 text-sm font-semibold text-brand">Batch không có dòng dữ liệu.</p>;
  return <>
    <div className="mt-6 hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] border-separate border-spacing-y-2 text-left text-sm"><thead><tr className="text-xs uppercase tracking-wide text-ink-muted"><th className="py-2 pr-3 pl-7">Dòng</th><th className="px-3 py-2">UPC / SKU</th><th className="px-3 py-2">Sản phẩm / NCC</th><th className="px-3 py-2">Kết quả</th></tr></thead><tbody>{rows.map((row) => <tr key={row.rowNumber} className="bg-surface-muted align-top"><td className="ui-list-marker-cell rounded-l-xl px-3 py-3 font-black"><ListItemMarker variant="bar" tone={rowPresentation(row.status).tone} />{row.rowNumber}</td><td className="px-3 py-3"><code className="block">{row.normalized.barcode || "—"}</code><code className="mt-1 block text-ink-muted">{row.normalized.skuCode || "—"}</code></td><td className="px-3 py-3"><strong>{row.normalized.productName || "—"}</strong><span className="mt-1 block text-ink-muted">{row.normalized.supplierCode || "—"} · {row.normalized.supplierName || "—"}</span></td><td className="rounded-r-xl px-3 py-3"><RowResult row={row} /></td></tr>)}</tbody></table></div>
    <div className="mt-6 grid gap-3 md:hidden">{rows.map((row) => <article key={row.rowNumber} className="ui-list-marker-card rounded-2xl border border-surface-strong bg-surface-muted p-4"><ListItemMarker variant="bar" tone={rowPresentation(row.status).tone} /><div className="flex items-start justify-between gap-3"><strong>Dòng {row.rowNumber}</strong><AdminListLabel category="Dòng catalog" presentation={rowPresentation(row.status)} /></div><p className="mt-3 break-words text-sm font-bold">{row.normalized.productName || "Chưa có tên sản phẩm"}</p><p className="mt-1 break-all text-xs text-ink-muted">UPC {row.normalized.barcode || "—"} · SKU {row.normalized.skuCode || "—"}</p><div className="mt-3"><RowResult row={row} showLabel={false} /></div></article>)}</div>
  </>;
}

function RowResult({ row, showLabel = true }: { row: Awaited<ReturnType<LifecycleAdminGateway["getCatalogImport"]>>["rows"][number]; showLabel?: boolean }) {
  return <div className="grid gap-2">{showLabel ? <AdminListLabel category="Kết quả kiểm tra" presentation={rowPresentation(row.status)} /> : null}{row.validationMessages.length ? <ul className="grid gap-2 text-danger">{row.validationMessages.map((message, index) => <li key={`${message.code}-${index}`} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 shrink-0" aria-hidden="true" size={16} /><span><strong className="block">{message.field}</strong>{message.message}</span></li>)}</ul> : null}</div>;
}

function StatusTag({ status }: { status: CatalogImportBatch["status"] }) {
  return <AdminListLabel category="Batch catalog" presentation={batchPresentation(status)} />;
}

function shortId(id: string) { return id.slice(0, 8); }
function formatBytes(bytes: number) { return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KiB`; }
function formatDateTime(value: string) { return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value)); }

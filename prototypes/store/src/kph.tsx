import { Camera as CameraIcon, CheckCircle2, CircleHelp, ClipboardList, Clock3, ImagePlus, Package, ScanBarcode, StickyNote } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { getApprovalTone, KPH_OPTIONS, type KphKind, type LocalDate } from "@coopfood-kph/kph-rules";
import { Camera } from "./camera";
import { displayDate, Evidence, Facts, Field, KindPicker, Modal, PhotoContent, PhotoPager, PhotoViewer } from "./controls";
import { checkDraft, describeDraft, kindNames, lookup, samplePhoto, statusNames,
  type Draft, type KphRecord, type Photo, type Unit } from "./model";

function ManualProduct({ barcode, name, opener, onClose, onSave }: {
  barcode: string; name: string; opener: HTMLElement | null; onClose: () => void; onSave: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  const [attempted, setAttempted] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const error = attempted && !value.trim() ? "Nhập tên hàng." : undefined;

  function save(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    if (!value.trim()) { input.current?.focus(); return; }
    onSave(value.trim());
  }

  return <Modal title="Nhập tên hàng" onClose={onClose} opener={opener} initialFocus={input}
    footer={<button className="primary" type="submit" form="manual-product-form">Lưu tên hàng</button>}>
    <p className="muted catalog-barcode">Mã vạch {barcode}</p>
    <form id="manual-product-form" onSubmit={save} noValidate>
      <Field id="manual-product-name" label="Tên hàng nhập tay" error={error} reserveError>
        <input ref={input} id="manual-product-name" value={value} aria-invalid={Boolean(error)}
          aria-describedby={error ? "manual-product-name-error" : undefined}
          onChange={event => setValue(event.currentTarget.value)} />
      </Field>
    </form>
  </Modal>;
}

function DraftNotes({ draft, opener, onClose, onSave }: {
  draft: Draft; opener: HTMLElement | null; onClose: () => void;
  onSave: (notes: Pick<Draft, "note" | "conditionDetail" | "resolutionDetail">) => void;
}) {
  const [notes, setNotes] = useState({ note: draft.note, conditionDetail: draft.conditionDetail, resolutionDetail: draft.resolutionDetail });
  return <Modal title="Ghi chú phiếu" onClose={onClose} opener={opener}
    footer={<button className="primary" type="submit" form="draft-notes-form">Lưu ghi chú</button>}>
    <form id="draft-notes-form" className="filter-form" onSubmit={event => { event.preventDefault(); onSave(notes); }}>
      {draft.condition === "OTHER" && <Field id="condition-detail" label="Mô tả tình trạng (tùy chọn)">
        <input id="condition-detail" value={notes.conditionDetail}
          onChange={event => setNotes({ ...notes, conditionDetail: event.currentTarget.value })} />
      </Field>}
      {draft.resolution === "OTHER" && <Field id="resolution-detail" label="Mô tả biện pháp (tùy chọn)">
        <input id="resolution-detail" value={notes.resolutionDetail}
          onChange={event => setNotes({ ...notes, resolutionDetail: event.currentTarget.value })} />
      </Field>}
      <Field id="note" label="Ghi chú (tùy chọn)">
        <textarea id="note" rows={3} value={notes.note} onChange={event => setNotes({ ...notes, note: event.currentTarget.value })} />
      </Field>
    </form>
  </Modal>;
}

export function KphForm({ active, draft, onDraft, date, onReview, onShelf, onHistory }: {
  active: boolean; draft: Draft; onDraft: (draft: Draft) => void; date: LocalDate;
  onReview: () => void; onShelf: () => void; onHistory: () => void;
}) {
  const [attempted, setAttempted] = useState(false);
  const [lookupRequested, setLookupRequested] = useState(false);
  const [camera, setCamera] = useState<"barcode" | "photo" | null>(null);
  const [editor, setEditor] = useState<"manual" | "catalog" | "notes" | null>(null);
  const [view, setView] = useState<number | null>(null);
  const [photoMessage, setPhotoMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const overlayOpener = useRef<HTMLButtonElement>(null);
  const errors = attempted ? checkDraft(draft) : {};
  const barcodeError = errors.barcode ?? (lookupRequested && !draft.barcode.trim() ? checkDraft(draft).barcode : undefined);
  const options = KPH_OPTIONS[draft.kind];
  const hasNotes = Boolean(draft.note.trim() || draft.conditionDetail.trim() || draft.resolutionDetail.trim());
  const hasOther = draft.condition === "OTHER" || draft.resolution === "OTHER";

  useEffect(() => {
    if (!active) {
      setCamera(null);
      setEditor(null);
      setView(null);
    }
  }, [active]);

  function update(changes: Partial<Draft>) { onDraft({ ...draft, ...changes }); }

  function productLookup(input: string) {
    const barcode = input.trim();
    if (!barcode) {
      setLookupRequested(true);
      document.getElementById("barcode")?.focus();
      return;
    }
    setLookupRequested(false);
    const product = lookup(barcode);
    update({ barcode, lookupState: product ? "found" : "miss", product, manualName: "" });
  }

  function changeKind(kind: KphKind) {
    update({
      kind, condition: KPH_OPTIONS[kind].defaultCondition, resolution: KPH_OPTIONS[kind].defaultResolution,
      conditionDetail: "", resolutionDetail: "",
    });
  }

  function openCamera(mode: "barcode" | "photo", opener: HTMLButtonElement) {
    overlayOpener.current = opener;
    setCamera(mode);
  }

  function openEditor(next: NonNullable<typeof editor>, opener: HTMLButtonElement) {
    overlayOpener.current = opener;
    setEditor(next);
  }

  function addPhotoFiles(files: File[]) {
    const images = files.filter(file => file.type.startsWith("image/"));
    const available = 3 - draft.photos.length;
    const accepted = images.slice(0, available);
    update({ photos: [...draft.photos, ...accepted.map(file => ({
      id: crypto.randomUUID(), src: URL.createObjectURL(file), name: file.name, blob: file,
    }))] });
    setPhotoMessage(files.length !== images.length ? "Chỉ thêm tệp ảnh." : images.length > available ? "Mỗi phiếu có tối đa 3 ảnh." : "");
  }

  function filesChanged(event: ChangeEvent<HTMLInputElement>) {
    addPhotoFiles(Array.from(event.currentTarget.files ?? []));
    event.currentTarget.value = "";
  }

  function addSample() {
    if (draft.photos.length === 3) return;
    setPhotoMessage("");
    update({ photos: [...draft.photos, { src: samplePhoto, name: "Ảnh minh chứng mẫu", id: crypto.randomUUID() }] });
  }

  function removePhoto(photo: Photo) {
    if (photo.blob) URL.revokeObjectURL(photo.src);
    update({ photos: draft.photos.filter(item => item.id !== photo.id) });
    setPhotoMessage("");
    requestAnimationFrame(() => document.getElementById("evidence-add")?.focus({ preventScroll: true }));
  }

  function review(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    const [first] = Object.keys(checkDraft(draft));
    if (!first) { onReview(); return; }
    const field = document.getElementById(first);
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }

  return <>
    <div className="page-heading">
      <div><h1 id="page-kph" tabIndex={-1}>Lập phiếu KPH</h1><p>Ngày phát hiện <strong>{displayDate(date)}</strong></p></div>
      <button id="kph-history-link" className="text-button" type="button" onClick={onHistory}><ClipboardList size={18} aria-hidden /> Lịch sử phiếu</button>
    </div>
    <form className="kph-draft" onSubmit={review} noValidate>
      <KindPicker value={draft.kind} onChange={changeKind} />
      <section className="draft-group draft-goods" aria-labelledby="goods-heading">
        <h2 id="goods-heading">Hàng hóa</h2>
        <div className="panel draft-content">
          <Field id="barcode" label="Mã vạch" error={barcodeError} reserveError>
            <div className="lookup-controls">
              <input id="barcode" inputMode="numeric" enterKeyHint="search" autoComplete="off" placeholder="Nhập mã trên bao bì" value={draft.barcode}
                aria-invalid={Boolean(barcodeError)} aria-describedby={barcodeError ? "barcode-error" : undefined}
                onChange={event => update({ barcode: event.currentTarget.value, lookupState: "idle", product: undefined, manualName: "" })}
                onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); productLookup(draft.barcode); } }} />
              <button className="icon-button" type="button" aria-label={draft.lookupState === "miss" ? "Quét lại" : "Quét mã vạch"} onClick={event => openCamera("barcode", event.currentTarget)}><ScanBarcode size={22} aria-hidden /></button>
              <button type="button" onClick={() => productLookup(draft.barcode)}>Tra mã</button>
            </div>
          </Field>
          <div className="catalog-slot" data-state={draft.lookupState}>
            {draft.product ? <CheckCircle2 size={20} aria-hidden />
              : draft.lookupState === "miss" ? <CircleHelp size={20} aria-hidden /> : <Package size={20} aria-hidden />}
            <div className="catalog-copy" role="status">
              <strong title={draft.product?.productName ?? draft.manualName}>
                {draft.product?.productName || (draft.lookupState === "manual" ? draft.manualName
                  : draft.lookupState === "miss" ? "Không tìm thấy mã" : "Chưa tra mã")}
              </strong>
              <span>{draft.product ? "SKU " + draft.product.sku + " · " + draft.product.supplier
                : draft.lookupState === "manual" ? "Hàng nhập tay"
                : draft.lookupState === "miss" ? draft.barcode : "Danh mục hàng hóa"}</span>
            </div>
            {draft.product && <button type="button" onClick={event => openEditor("catalog", event.currentTarget)}>Chi tiết</button>}
            {(draft.lookupState === "miss" || draft.lookupState === "manual") &&
              <button id="manual-name" type="button" onClick={event => openEditor("manual", event.currentTarget)}>
                {draft.lookupState === "manual" ? "Sửa tên" : "Nhập tay"}
              </button>}
          </div>
        </div>
      </section>

      <section className="draft-group draft-treatment" aria-labelledby="condition-heading">
        <h2 id="condition-heading">Tình trạng và xử lý</h2>
        <div className="panel draft-content">
          <div className="form-grid">
            <Field id="condition" label="Tình trạng">
              <select id="condition" value={draft.condition} onChange={event => update({ condition: event.currentTarget.value as Draft["condition"], conditionDetail: "" })}>
                {options.conditions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </Field>
            <Field id="resolution" label="Biện pháp xử lý">
              <select id="resolution" value={draft.resolution} onChange={event => update({ resolution: event.currentTarget.value as Draft["resolution"], resolutionDetail: "" })}>
                {options.resolutions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </Field>
            <Field id="quantity" label="Số lượng" error={errors.quantity} reserveError>
              <input id="quantity" inputMode={draft.unit === "kg" ? "decimal" : "numeric"} value={draft.quantity}
                aria-invalid={Boolean(errors.quantity)} aria-describedby={errors.quantity ? "quantity-error" : undefined}
                onChange={event => update({ quantity: event.currentTarget.value })} />
            </Field>
            <Field id="unit" label="Đơn vị">
              <select id="unit" value={draft.unit} onChange={event => update({ unit: event.currentTarget.value as Unit })}><option>EA</option><option>kg</option></select>
            </Field>
          </div>
          <div className="draft-tools">
            <button type="button" className="text-button" data-has-notes={hasNotes || hasOther}
              aria-label={hasNotes ? "Ghi chú, đã có nội dung" : hasOther ? "Ghi chú và mô tả khác" : undefined}
              onClick={event => openEditor("notes", event.currentTarget)}><StickyNote size={18} aria-hidden /> Ghi chú</button>
            <button id="kph-shelf-link" type="button" className="text-button" onClick={onShelf}><Clock3 size={18} aria-hidden /> Tra hạn lùi</button>
          </div>
        </div>
      </section>

      <section className="draft-group draft-evidence" aria-labelledby="evidence-heading">
        <div className="draft-group-heading">
          <h2 id="evidence-heading">Ảnh minh chứng</h2>
          <span role="status">{draft.photos.length}/3 ảnh</span>
        </div>
        <div className="panel draft-content">
          <Evidence reserveSlots photos={draft.photos} onOpen={(index, opener) => {
            overlayOpener.current = opener;
            setView(index);
          }} onRemove={removePhoto} idPrefix="draft-photo-" />
          <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={filesChanged} />
          <div className="actions">
            <button id="evidence-add" type="button" disabled={draft.photos.length >= 3} onClick={() => fileInput.current?.click()}
              aria-describedby={errors["evidence-add"] ? "evidence-add-error" : undefined}><ImagePlus size={17} aria-hidden /> Thêm ảnh</button>
            <button type="button" disabled={draft.photos.length >= 3} onClick={event => openCamera("photo", event.currentTarget)}><CameraIcon size={17} aria-hidden /> Chụp ảnh</button>
            <button className="text-button" type="button" disabled={draft.photos.length >= 3} onClick={addSample}>Dùng ảnh mẫu</button>
          </div>
          <p id="evidence-add-error" className="field-error" data-reserved="true" aria-live="polite">
            {photoMessage || errors["evidence-add"]}
          </p>
        </div>
      </section>
      <div className="draft-review-action action-bar">
        <button className="primary" id="review-open" type="submit">Xem lại phiếu</button>
      </div>
    </form>
    {active && camera === "barcode" && <Camera mode="barcode" opener={overlayOpener.current} onClose={() => setCamera(null)} onScan={code => { productLookup(code); setCamera(null); requestAnimationFrame(() => document.getElementById("barcode")?.focus()); }} />}
    {active && camera === "photo" && <Camera mode="photo" opener={overlayOpener.current} onClose={() => setCamera(null)} onCapture={file => { addPhotoFiles([file]); setCamera(null); }} />}
    {active && editor === "manual" && <ManualProduct barcode={draft.barcode} name={draft.manualName} opener={overlayOpener.current}
      onClose={() => setEditor(null)} onSave={manualName => { update({ lookupState: "manual", manualName }); setEditor(null); }} />}
    {active && editor === "catalog" && draft.product && <Modal title="Hàng trong danh mục" onClose={() => setEditor(null)} opener={overlayOpener.current}>
      <strong>{draft.product.productName}</strong>
      <Facts rows={[["Mã vạch", draft.barcode], ["SKU", draft.product.sku], ["Nhà cung cấp", draft.product.supplier]]} />
    </Modal>}
    {active && editor === "notes" && <DraftNotes draft={draft} opener={overlayOpener.current}
      onClose={() => setEditor(null)} onSave={notes => { update(notes); setEditor(null); }} />}
    {active && view !== null && <PhotoViewer photos={draft.photos} index={view} opener={overlayOpener.current} onIndex={setView} onClose={() => setView(null)} />}
  </>;
}

function usePhotoPage(idPrefix: string) {
  const [photo, setPhoto] = useState<number | null>(null);
  const origin = useRef(0);
  function openPhoto(index: number) {
    origin.current = index;
    setPhoto(index);
  }
  function backToRecord() {
    setPhoto(null);
    requestAnimationFrame(() => document.getElementById(idPrefix + origin.current)?.focus());
  }
  return { photo, setPhoto, openPhoto, backToRecord };
}

export function ReviewDraft({ draft, date, onClose, onEdit, onSend }: {
  draft: Draft; date: LocalDate; onClose: () => void; onEdit: (id: string) => void; onSend: () => void;
}) {
  const { photo, setPhoto, openPhoto, backToRecord } = usePhotoPage("review-photo-");
  const summary = describeDraft(draft);
  return <Modal title={photo === null ? "Xem lại phiếu" : "Ảnh minh chứng"} onClose={onClose}
    onBack={photo === null ? undefined : backToRecord} returnFocus={false}
    footer={photo === null
      ? <button className="primary" type="button" onClick={onSend}>Gửi phiếu</button>
      : <PhotoPager index={photo} count={draft.photos.length} onIndex={setPhoto} />}>
    {photo !== null ? <PhotoContent photo={draft.photos[photo]!} /> : <>
      <div className="record-identity">
        <strong className="review-product">{summary.productName}</strong>
        <div className="record-quantity"><span>Số lượng</span><strong>{draft.quantity} {draft.unit}</strong></div>
      </div>
      <section className="detail-section review-section">
        <div className="section-heading"><h3>Hàng hóa</h3><button className="text-button" type="button" aria-label="Sửa hàng hóa"
          onClick={() => onEdit(draft.lookupState === "manual" ? "manual-name" : "barcode")}>Sửa</button></div>
        <Facts rows={[["Loại phiếu", kindNames[draft.kind]], ["Ngày phát hiện", displayDate(date)],
          ["Mã vạch", draft.barcode], ["Kết quả tra", draft.lookupState === "found" ? "Tìm thấy trong danh mục" : "Không tìm thấy · Nhập tay"],
          ...(summary.sku ? [["SKU", summary.sku] as const] : []),
          ...(summary.supplier ? [["Nhà cung cấp", summary.supplier] as const] : []),
        ]} />
      </section>
      <section className="detail-section review-section">
        <div className="section-heading"><h3>Tình trạng và xử lý</h3><button className="text-button" type="button"
          aria-label="Sửa xử lý" onClick={() => onEdit("condition")}>Sửa</button></div>
        <Facts rows={[["Tình trạng", summary.condition], ["Biện pháp", summary.resolution],
          ...(draft.note.trim() ? [["Ghi chú", draft.note.trim()] as const] : []),
        ]} />
      </section>
      <section className="detail-section review-section">
        <div className="section-heading"><h3>Ảnh minh chứng</h3><button className="text-button" type="button" aria-label="Sửa ảnh"
          onClick={() => onEdit(draft.photos.length === 3 ? "draft-photo-0" : "evidence-add")}>Sửa</button></div>
        <Evidence photos={draft.photos} onOpen={openPhoto} idPrefix="review-photo-" />
      </section>
    </>}
  </Modal>;
}

export function KphDetail({ record, canReview, notice, onClose, onReview }: {
  record: KphRecord; canReview: boolean; notice: string; onClose: () => void;
  onReview: (status: "APPROVED" | "REJECTED") => void;
}) {
  const { photo, setPhoto, openPhoto, backToRecord } = usePhotoPage("record-photo-");
  const pending = canReview && record.status === "PENDING";
  const outcome = useRef<HTMLParagraphElement>(null);
  function decide(status: "APPROVED" | "REJECTED") {
    onReview(status);
    requestAnimationFrame(() => outcome.current?.focus());
  }
  const footer = photo !== null ? <PhotoPager index={photo} count={record.photos.length} onIndex={setPhoto} />
    : pending ? <>
      <button type="button" onClick={() => decide("REJECTED")}>Không duyệt</button>
      <button className="primary" type="button" onClick={() => decide("APPROVED")}>Duyệt</button>
    </> : notice && <p role="status" className="record-outcome" ref={outcome} tabIndex={-1}>{notice}</p>;
  return <Modal title={photo === null ? record.productName : "Ảnh minh chứng"} onClose={onClose}
    onBack={photo === null ? undefined : backToRecord} returnFocus={false} footer={footer}>
    {photo !== null ? <PhotoContent photo={record.photos[photo]!} /> : <>
      <div className="record-identity">
        <div className="detail-status"><span className="badge" data-tone={getApprovalTone(record.status)}>{statusNames[record.status]}</span>
          <span>{record.kind} · {displayDate(record.date)}</span></div>
        <div className="record-quantity"><span>Số lượng</span><strong>{record.quantity} {record.unit}</strong></div>
      </div>
      <Facts rows={[
        ["Mã vạch", record.barcode], ["Kết quả tra", record.lookup === "FOUND" ? "Tìm thấy trong danh mục" : "Không tìm thấy · Nhập tay"],
        ...(record.sku ? [["SKU", record.sku] as const] : []),
        ...(record.supplier ? [["Nhà cung cấp", record.supplier] as const] : []),
        ["Tình trạng", record.condition], ["Biện pháp", record.resolution], ["Người phát hiện", record.actor],
        ...(canReview || record.reviewer ? [["Người duyệt", record.reviewer || "—"] as const] : []),
        ...(record.note ? [["Ghi chú", record.note] as const] : []),
      ]} />
      <section className="detail-section"><h3>Ảnh minh chứng</h3><Evidence photos={record.photos} onOpen={openPhoto} idPrefix="record-photo-" /></section>
    </>}
  </Modal>;
}

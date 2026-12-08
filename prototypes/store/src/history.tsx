import { ChevronDown, ChevronRight, Download, ListFilter, SquareCheck } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  getApprovalTone, parseDisplayDate, type KphKind, type LocalDate,
} from "@coopfood-kph/kph-rules";
import { DateField, displayDate, Field, KindPicker, Modal } from "./controls";
import { downloadApproved, mayExport, roles, statusNames, type KphRecord, type Role, type Status } from "./model";

const pageSize = 25;
const orderLabels = {
  created: "Mới lập nhất", date: "Ngày phát hiện", productName: "Tên hàng", supplier: "Nhà cung cấp",
  quantity: "Số lượng", condition: "Tình trạng", resolution: "Biện pháp", status: "Kết quả duyệt",
} as const;
type Order = keyof typeof orderLabels;
type Filters = {
  start: string; end: string; status: "" | Status; order: Order; direction: "asc" | "desc";
};
const initialFilters: Filters = { start: "", end: "", status: "", order: "created", direction: "desc" };
const collate = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
const quantity = (record: KphRecord) => Number(record.quantity.replace(",", "."));

function filterRecords(records: readonly KphRecord[], start: LocalDate | "", end: LocalDate | "") {
  return records.filter(record => (!start || record.date >= start) && (!end || record.date <= end));
}

function sortRecords(records: KphRecord[], filters: Filters) {
  return records.sort((left, right) => {
    const key = filters.order;
    const direction = filters.direction === "asc" ? 1 : -1;
    let first = 0;
    if (key === "quantity") first = quantity(left) - quantity(right);
    else if (key === "status") first = collate.compare(statusNames[left.status], statusNames[right.status]);
    else if (key === "created") first = (Date.parse(left.createdAt) - Date.parse(right.createdAt));
    else first = collate.compare(left[key], right[key]);
    return first * direction || (Date.parse(right.createdAt) - Date.parse(left.createdAt)) || right.id.localeCompare(left.id);
  });
}

function FilterDialog({ current, today, onApply, onClose, opener }: {
  current: Filters; today: LocalDate; onApply: (filters: Filters) => void; onClose: () => void; opener?: HTMLElement | null;
}) {
  const formId = useId();
  const [value, setValue] = useState(current);
  const [errors, setErrors] = useState<Record<string, string>>({});
  function apply(event: FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    const parse = (input: string, id: string) => {
      try { return input.trim() ? parseDisplayDate(input) : ""; }
      catch { next[id] = "Nhập ngày hợp lệ theo dd/mm/yyyy."; return ""; }
    };
    const start = parse(value.start, "history-start");
    const end = parse(value.end, "history-end");
    if (start && end && end < start) next["history-end"] = "Ngày kết thúc phải từ ngày bắt đầu trở đi.";
    if (Object.keys(next).length) {
      setErrors(next);
      document.getElementById(Object.keys(next)[0]!)?.focus();
      return;
    }
    onApply({ ...value, start: start ? displayDate(start) : "", end: end ? displayDate(end) : "" });
  }

  return <Modal title="Lọc và sắp xếp" onClose={onClose} opener={opener} footer={<>
    <button type="button" onClick={() => onApply(initialFilters)}>Xóa lọc</button>
    <button className="primary" type="submit" form={formId}>Áp dụng</button>
  </>}>
    <form id={formId} className="filter-form" onSubmit={apply} noValidate>
      <div className="form-grid">
        <DateField id="history-start" label="Từ ngày" value={value.start} error={errors["history-start"]}
          onChange={start => { setValue({ ...value, start }); setErrors({}); }} />
        <DateField id="history-end" label="Đến ngày" value={value.end} error={errors["history-end"]}
          onChange={end => { setValue({ ...value, end }); setErrors({}); }} />
      </div>
      <button type="button" className="text-button" onClick={() => {
        setValue({ ...value, start: displayDate(today), end: displayDate(today) });
        setErrors({});
      }}>Hôm nay</button>
      <Field id="history-status" label="Kết quả duyệt">
        <select id="history-status" value={value.status} onChange={event => setValue({ ...value, status: event.currentTarget.value as Filters["status"] })}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(statusNames).map(([status, label]) => <option value={status} key={status}>{label}</option>)}
        </select>
      </Field>
      <div className="form-grid">
        <Field id="history-order" label="Sắp xếp theo">
          <select id="history-order" value={value.order} onChange={event => setValue({ ...value, order: event.currentTarget.value as Order })}>
            {Object.entries(orderLabels).map(([order, label]) => <option value={order} key={order}>{label}</option>)}
          </select>
        </Field>
        <Field id="history-direction" label="Thứ tự">
          <select id="history-direction" value={value.direction} onChange={event => setValue({ ...value, direction: event.currentTarget.value as Filters["direction"] })}>
            <option value="desc">Giảm dần</option><option value="asc">Tăng dần</option>
          </select>
        </Field>
      </div>
    </form>
  </Modal>;
}

function SelectRows({ label, accessibleLabel, iconOnly, ids, selected, toggle }: {
  label: string; accessibleLabel?: string; iconOnly?: boolean; ids: readonly string[]; selected: ReadonlySet<string>; toggle: (ids: readonly string[]) => void;
}) {
  const count = ids.filter(id => selected.has(id)).length;
  return <label className="check-option" title={iconOnly ? accessibleLabel : undefined}>
    <input type="checkbox" aria-label={accessibleLabel} checked={ids.length > 0 && count === ids.length}
      ref={element => { if (element) element.indeterminate = count > 0 && count < ids.length; }}
      onChange={() => toggle(ids)} />
    <span className={iconOnly ? "visually-hidden" : undefined}>{label}</span>
  </label>;
}

function RecordRow({ record, grouped, choosing, selected, onToggle, onOpen }: {
  record: KphRecord; grouped: boolean; choosing: boolean; selected: boolean; onToggle: () => void; onOpen: () => void;
}) {
  return <li className="record-row" data-selected={selected}>
    <div className="record-body">
      <button className="record-open" id={"history-" + record.id} type="button" onClick={onOpen}>
        <span className="row-main">
          <strong>{record.productName}</strong><span className="row-meta">{record.sku ? "SKU " + record.sku : "Mã vạch " + record.barcode}</span>
        </span>
        <span className="row-side"><strong>{record.quantity} {record.unit}</strong>{!grouped && <span className="row-meta">{displayDate(record.date)}</span>}</span>
        <ChevronRight size={17} aria-hidden className={choosing ? "record-chevron-hidden" : undefined} />
      </button>
      <div className="record-summary">
        <span className="badge" data-tone={getApprovalTone(record.status)}>{statusNames[record.status]}</span>
        <span className="row-meta">{record.condition} · {record.resolution}</span>
      </div>
    </div>
    {choosing && <label className="row-check">
      <input type="checkbox" aria-label={"Chọn " + record.productName + " · " + record.id}
        checked={selected} onChange={onToggle} />
    </label>}
  </li>;
}

function groupRuns(records: readonly KphRecord[]) {
  const groups: { date: LocalDate; rows: KphRecord[] }[] = [];
  for (const record of records) {
    const last = groups.at(-1);
    if (last?.date === record.date) last.rows.push(record);
    else groups.push({ date: record.date, rows: [record] });
  }
  return groups;
}

export function History({ active, records, role, onRole, kind, onKind, today, onOpen }: {
  active: boolean; records: readonly KphRecord[]; role: Role; onRole: (role: Role) => void;
  kind: KphKind; onKind: (kind: KphKind) => void; today: LocalDate; onOpen: (record: KphRecord) => void;
}) {
  const [filters, setFilters] = useState(initialFilters);
  const [choosing, setChoosing] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [grouped, setGrouped] = useState(true);
  const [collapsed, setCollapsed] = useState<ReadonlySet<LocalDate>>(new Set());
  const [limit, setLimit] = useState(pageSize);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const exportInFlight = useRef(false);
  const overlayOpener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!active) {
      setFilterOpen(false);
      setExportOpen(false);
    }
  }, [active]);
  const dateMatches = filterRecords(records, filters.start ? parseDisplayDate(filters.start) : "", filters.end ? parseDisplayDate(filters.end) : "");
  const matches = sortRecords(dateMatches.filter(record => record.kind === kind && (!filters.status || record.status === filters.status)), filters);
  const shown = matches.slice(0, limit);
  const typeTotals = { TPCN: 0, TPTS: 0 };
  for (const record of dateMatches) typeTotals[record.kind]++;
  const selection = matches.filter(record => selected.has(record.id));
  const eligible = selection.filter(record => record.status === "APPROVED").length;
  const skipped = selection.length - eligible;
  const exportAllowed = mayExport(role);
  const unseen = selection.filter(record => !shown.includes(record)).length;
  const hasFilter = Boolean(filters.start || filters.end || filters.status || filters.order !== "created" || filters.direction !== "desc");

  function openFilters(opener: HTMLButtonElement) {
    overlayOpener.current = opener;
    setFilterOpen(true);
  }

  function resetSelection() {
    setLimit(pageSize);
    setSelected(new Set());
    setCollapsed(new Set());
    setNotice("");
  }

  function changeKind(next: KphKind) {
    if (next === kind) return;
    onKind(next);
    resetSelection();
  }

  function toggle(ids: readonly string[]) {
    setNotice("");
    setSelected(previous => {
      const next = new Set(previous);
      const checked = ids.every(id => previous.has(id));
      for (const id of ids) {
        if (checked) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function loadMore() {
    const record = matches[limit];
    if (!record) return;
    setLimit(limit + pageSize);
    setCollapsed(previous => new Set([...previous].filter(day => day !== record.date)));
    requestAnimationFrame(() => document.getElementById("history-" + record.id)?.focus());
  }

  async function doExport() {
    if (exportInFlight.current || !eligible || !exportAllowed) return;
    exportInFlight.current = true;
    setExporting(true);
    setNotice("");
    try {
      await downloadApproved(kind, selection);
      setExportOpen(false);
      setNotice("Đã xuất " + eligible + " phiếu." + (skipped ? " Bỏ qua " + skipped + " phiếu." : ""));
    } catch {
      setNotice("Không xuất được Excel. Vui lòng thử lại.");
    } finally {
      exportInFlight.current = false;
      setExporting(false);
    }
  }

  function row(record: KphRecord) {
    return <RecordRow key={record.id} record={record} grouped={grouped} choosing={choosing} selected={selected.has(record.id)}
      onToggle={() => toggle([record.id])} onOpen={() => onOpen(record)} />;
  }

  return <>
    <div className="page-heading">
      <h1 id="page-history" tabIndex={-1}>Lịch sử phiếu KPH</h1>
      <Field id="role" label="Vai trò mẫu">
        <select id="role" value={role} onChange={event => {
          onRole(event.currentTarget.value as Role); resetSelection(); setChoosing(false);
        }}>
          {Object.entries(roles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
    </div>
    <div className="history-command-bar">
      <KindPicker value={kind} onChange={changeKind} counts={typeTotals} />
      <div className="actions history-actions">
        <button id="history-filter" type="button" data-filter={hasFilter} aria-label={hasFilter ? "Lọc, đang áp dụng" : "Lọc"}
          onClick={event => openFilters(event.currentTarget)}><ListFilter size={18} aria-hidden /> Lọc</button>
        <button type="button" aria-pressed={choosing} onClick={() => {
          if (choosing) { setSelected(new Set()); setNotice(""); }
          setChoosing(!choosing);
        }}><SquareCheck size={18} aria-hidden /> {choosing ? "Xong" : "Chọn"}</button>
      </div>
    </div>
    <div className="history-list-options">
      <label className="check-option"><input type="checkbox" checked={grouped} onChange={event => setGrouped(event.currentTarget.checked)} /> Nhóm theo ngày</label>
      <div className="history-count-slot">
        <span>{shown.length} / {matches.length} phiếu</span>
        {choosing && shown.length > 0 &&
          <SelectRows label="Chọn đã tải" iconOnly accessibleLabel={"Chọn " + shown.length + " phiếu đã tải"}
            ids={shown.map(record => record.id)} selected={selected} toggle={toggle} />}
      </div>
    </div>
    {shown.length === 0 ? <div className="panel empty-state"><p>Không có phiếu phù hợp.</p><button className="text-button" type="button" onClick={event => openFilters(event.currentTarget)}>Điều chỉnh bộ lọc</button></div>
      : grouped ? <div className="history-groups">{groupRuns(shown).map(({ date, rows }) => {
        const expanded = !collapsed.has(date);
        const dayIds = matches.filter(record => record.date === date).map(record => record.id);
        const groupId = "group-" + rows[0]!.id;
        return <section key={groupId} aria-labelledby={groupId + "-title"}>
          <div className="record-day">
            <h2><button className="group-button" type="button" id={groupId + "-title"} aria-expanded={expanded}
              aria-controls={groupId + "-rows"} onClick={() => setCollapsed(previous => {
                const next = new Set(previous);
                if (next.has(date)) next.delete(date);
                else next.add(date);
                return next;
              })}>{displayDate(date)} <ChevronDown size={17} aria-hidden /></button></h2>
            <div className="history-day-slot">
              {choosing ? <SelectRows label={"Cả ngày · " + dayIds.length}
                accessibleLabel={"Chọn cả ngày · " + dayIds.length + " phiếu · " + displayDate(date)}
                ids={dayIds} selected={selected} toggle={toggle} /> : <span className="count">{dayIds.length} phiếu</span>}
            </div>
          </div>
          <ul id={groupId + "-rows"} hidden={!expanded} className="panel plain-list">{rows.map(row)}</ul>
        </section>;
      })}</div> : <ul className="panel plain-list">{shown.map(row)}</ul>}
    {shown.length < matches.length && <button type="button" className="load-more" onClick={loadMore}>Hiển thị thêm</button>}
    {choosing && <div className="history-selection action-bar">
      <div className="selection-feedback">
        <p role="status"><strong>Đã chọn {selection.length} phiếu</strong>{unseen > 0 && <span> · {unseen} chưa hiển thị</span>}</p>
        {notice && !exportOpen && <p role="status">{notice}</p>}
        {exportAllowed && selection.length > 0 && !eligible && <p id="export-eligibility">Chọn phiếu đã duyệt để xuất.</p>}
      </div>
      {exportAllowed && <button id="history-export" className="primary" type="button" disabled={!eligible}
        aria-describedby={selection.length > 0 && !eligible ? "export-eligibility" : undefined}
        onClick={event => {
          overlayOpener.current = event.currentTarget;
          setNotice("");
          setExportOpen(true);
        }}><Download size={17} aria-hidden /> Xuất Excel</button>}
    </div>}
    {active && filterOpen && <FilterDialog opener={overlayOpener.current} current={filters} today={today} onClose={() => setFilterOpen(false)} onApply={next => {
      setFilters(next); resetSelection(); setFilterOpen(false);
    }} />}
    {active && exportOpen && <Modal title="Xuất Excel" centered busy={exporting} opener={overlayOpener.current} onClose={() => setExportOpen(false)}
      footer={<button className="primary" type="button" disabled={exporting || !eligible} onClick={() => { void doExport(); }}>
        {exporting ? "Đang tạo Excel…" : "Tải Excel"}
      </button>}>
      <p><strong>{eligible} phiếu {kind} đủ điều kiện xuất.</strong></p>
      {skipped > 0 && <p>{skipped} phiếu chưa duyệt hoặc không duyệt sẽ được bỏ qua.</p>}
      {notice && <p role="alert" className="notice notice-warning">{notice}</p>}
    </Modal>}
  </>;
}

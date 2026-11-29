import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button, Field, Input } from "@coopfood-kph/ui";
import { ChevronRight, FileCheck2, FileText, History, TriangleAlert } from "lucide-react";
import { formatDisplayDate, type LocalDate } from "@coopfood-kph/kph-rules";
import type { DateLot } from "./date-api";
import { OnlineApiError } from "./online-kph";
import { StorePageHero, StorePageLayout, StorePageSurface } from "./store-page-hero";
import { assessDateLot } from "./store-date-assessment";
import { periodLabel, presetPeriod } from "./store-date-report-model";
import { DateConditionLabel, DateProcessingLabel } from "./store-date-label";
import { StoreActionDock } from "./store-action-dock";
import { StoreSearchField } from "./store-search-field";
import type { StoreSessionGateway } from "./store-session-api";
import { StoreSheet } from "./store-sheet";
import type { ReportPreset, ReportSummary } from "./store-report-api";
import { useBusinessDate } from "./use-business-date";
import "./store-date-report.css";
import "./store-report-soft.css";
import "./store-online-reports.css";

const presets = [
  { id: "all", title: "Báo cáo tổng hợp", icon: FileText, tone: "mint" },
  { id: "attention", title: "Hàng cần chú ý", icon: TriangleAlert, tone: "peach" },
  { id: "resolved", title: "Hàng đã xử lý", icon: FileCheck2, tone: "sky" },
] as const;
type Props = { userId: string; storeId: string; gateway: StoreSessionGateway; csrf: string;
  suspended: boolean; verifiedAt: number; refreshScope: () => void };
type ReportPosition = { search: string; page: number };
type ReportView = ReportPosition & (
  | { mode: "menu" }
  | { mode: "source"; preset: ReportPreset }
  | { mode: "history" }
  | { mode: "document"; document: ReportSummary }
);
const firstPage = { page: 1, search: "" };
const menu: ReportView = { mode: "menu", ...firstPage };
const historyField = "storeReportView";

function reportHistoryKey(): string | undefined {
  const key = window.history.state?.[historyField];
  return typeof key === "string" ? key : undefined;
}
const dateLabel = (value: string) => formatDisplayDate(value as LocalDate);
const qty = (value: string, unit: string) => value.replace(".", ",") + " " + unit;

export function StoreOnlineReports(props: Props) {
  const { gateway, storeId, userId, suspended, verifiedAt, refreshScope } = props;
  const scope = useQuery({ queryKey: ["report-access", userId, storeId, verifiedAt], enabled: !suspended,
    queryFn: ({signal}) => gateway.date.listStores(signal), retry: false, gcTime: 0, placeholderData: keepPreviousData });
  const expired = scope.error instanceof OnlineApiError && scope.error.status === 401;
  useEffect(() => { if (expired) refreshScope(); }, [expired, refreshScope]);
  const allowed = scope.data?.some(store => store.id === storeId && store.capabilities.includes("REPORT"));
  const verifying = suspended || scope.isFetching;
  if (!allowed || scope.isError) return <StorePageLayout><StorePageHero header={{subtitle:"Lô theo dõi DATE"}}/><StorePageSurface className="store-online-content">
    {verifying ? <p role="status">Đang kiểm tra quyền báo cáo…</p> : scope.isError ?
      <div role="alert">Chưa tải được quyền báo cáo. <Button onClick={() => void scope.refetch()}>Thử lại</Button></div> :
      <p role="status">Tài khoản chưa có quyền báo cáo tại cửa hàng này.</p>}
  </StorePageSurface></StorePageLayout>;
  return <ReportWorkspace key={`${userId}:${storeId}`} {...props} suspended={verifying}/>;
}

function ReportWorkspace({ userId, storeId, gateway, csrf, suspended, refreshScope }: Props) {
  const [view, setView] = useState<ReportView>(menu);
  const views = useRef(new Map<string, ReportView>());
  const backPending = useRef(false);
  const { mode, search, page } = view;
  const preset = view.mode === "source" ? view.preset : "all";
  const document = view.mode === "document" ? view.document : undefined;
  const [selected,setSelected] = useState(new Map<string,number>());
  const [kind,setKind] = useState<"month"|"week">("month");
  const [title,setTitle] = useState("");
  const [confirmation,setConfirmation] = useState<{period:ReturnType<typeof presetPeriod>; date:LocalDate}>();
  const [naming,setNaming] = useState(false);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const alive = useRef(true);
  const attempt = useRef({ signature:"", key:"" });
  useEffect(() => { alive.current=true; return () => { alive.current=false; }; }, []);
  const api = gateway.reports;
  const day = useBusinessDate();
  const scopeKey = ["date-reports",userId,storeId];
  const options = { retry:false, gcTime:0 };
  const source = useQuery({ ...options, queryKey:[...scopeKey,"source",preset,search,page,day],
    enabled:mode==="source" && !suspended, queryFn:({signal})=>api.source(storeId,preset,search,page,signal) });
  const history = useQuery({ ...options, queryKey:[...scopeKey,"history",search,page],
    enabled:mode==="history" && !suspended, queryFn:({signal})=>api.history(storeId,search,page,signal) });
  const rows = useQuery({ ...options, queryKey:[...scopeKey,"rows",document?.id,page],
    enabled:mode==="document" && !!document && !suspended, queryFn:({signal})=>api.rows(storeId,document!.id,page,signal) });
  const active = mode==="history" ? history : mode==="document" ? rows : source;
  const denied = active.error instanceof OnlineApiError && [401,403].includes(active.error.status ?? 0);
  useEffect(() => { if (denied) refreshScope(); },[denied,refreshScope]);
  const currentTitle = presets.find(item => item.id === preset)!.title;
  const asOf = (mode==="document" ? document?.asOf : source.data?.businessDate) as LocalDate | undefined;
  const period = asOf && presetPeriod(kind,asOf);
  const pages = active.data?.totalPages ?? 0;

  const showView = useCallback((next: ReportView) => {
    setView(next);
    setError("");
    setNaming(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  useEffect(() => {
    function restoreView() {
      backPending.current = false;
      if (window.location.hash !== "#reports") return;
      const key = reportHistoryKey();
      showView((key && views.current.get(key)) || menu);
    }
    window.addEventListener("popstate", restoreView);
    return () => window.removeEventListener("popstate", restoreView);
  }, [showView]);

  function navigate(next: ReportView, action: "pushState" | "replaceState" = "pushState") {
    const previousKey = reportHistoryKey();
    const previous = previousKey && views.current.get(previousKey);
    // A new branch discards forward entries. Only the parent and its child are needed.
    views.current.clear();
    if (action === "pushState" && previousKey && previous) views.current.set(previousKey, previous);
    // Only an opaque key belongs in browser history. Private report data lives in this scoped mount.
    const key = crypto.randomUUID();
    views.current.set(key, next);
    window.history[action]({ ...window.history.state, [historyField]: key }, "");
    showView(next);
  }
  function back() {
    if (backPending.current) return;
    backPending.current = true;
    window.history.back();
  }
  function updatePosition(change: Partial<ReportPosition>) {
    const next = { ...view, ...change };
    const key = reportHistoryKey();
    if (key && views.current.has(key)) views.current.set(key, next);
    setView(next);
  }
  function toggle(id: string, version: number) {
    setSelected(previous => {
      const next = new Map(previous);
      if (next.has(id)) next.delete(id); else next.set(id,version);
      return next;
    });
  }
  async function save() {
    if (!confirmation || !selected.size || !title.trim() || saving) return;
    const items = Array.from(selected, ([lotId,version]) => ({lotId,version})).sort((a,b)=>a.lotId.localeCompare(b.lotId));
    const body = { title:title.trim(), periodStart:confirmation.period.start, periodEnd:confirmation.period.end, items };
    const signature = JSON.stringify(body);
    if (attempt.current.signature!==signature) attempt.current={signature,key:crypto.randomUUID()};
    const composerKey = reportHistoryKey();
    setSaving(true); setError("");
    try {
      const saved = await api.create(storeId,body,attempt.current.key,csrf);
      if (!alive.current || composerKey !== reportHistoryKey()) return;
      setSelected(new Map());
      navigate({ mode: "history", ...firstPage }, "replaceState");
      navigate({ mode: "document", document: saved, ...firstPage });
    } catch (reason) {
      if (!alive.current || composerKey !== reportHistoryKey()) return;
      if (reason instanceof OnlineApiError && [401,403].includes(reason.status ?? 0)) {
        setNaming(false); refreshScope(); return;
      }
      setError(reason instanceof OnlineApiError ? reason.message : "Chưa nhận được xác nhận lưu. Hãy thử lại.");
      if (reason instanceof OnlineApiError && ["DATE_REPORT_SOURCE_CHANGED","DATE_REPORT_PERIOD_CLOSED","DATE_REPORT_LOT_NOT_FOUND"].includes(reason.code ?? "")) {
        setNaming(false); setSelected(new Map()); void source.refetch();
      }
    } finally { if (alive.current) setSaving(false); }
  }
  const heading = mode==="menu" ? "Chọn báo cáo" : mode==="history" ? "Lịch sử báo cáo" : mode==="source" ? currentTitle : document?.title;
  const changeSearch = (value: string) => updatePosition({ page: 1, search: value });
  const lotRows = mode==="source" ? source.data?.items : rows.data?.items;
  let content: ReactNode;
  if (mode==="menu") content = <section className="report-type-list" aria-label="Loại báo cáo">
    {presets.map(({id,title:label,icon:Icon,tone}) => <button key={id} data-report-tone={tone} className="report-type-card" onClick={()=>{
      setTitle(label); setSelected(new Map()); attempt.current={signature:"",key:""};
      navigate({ mode: "source", preset: id, ...firstPage });
    }}><span className="report-type-icon"><Icon aria-hidden="true"/></span><strong>{label}</strong><ChevronRight aria-hidden="true"/></button>)}
  </section>;
  else content = <>
    {mode!=="document" && <StoreSearchField label={mode==="history" ? "Tìm báo cáo" : "Tìm lô"} placeholder={mode==="history" ? "Tên hoặc mã báo cáo" : "SKU, tên hàng hoặc mã lô"} value={search} onValueChange={changeSearch} maxLength={128}/>}
    {mode==="source" && <div className="report-online-controls"><label>Kỳ báo cáo <select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}>
      <option value="month">Tháng này</option><option value="week">Tuần này</option></select></label>
      {period && <span>{periodLabel(period)}</span>}</div>}
    {mode==="document" && document && <div className="report-online-summary">
      <strong>{dateLabel(document.periodStart)} – {dateLabel(document.periodEnd)}</strong>
      <span>Chốt {dateLabel(document.asOf)} · {document.createdBy.displayName} · {document.store.name}</span>
      <p>{document.rowCount} lô · Còn theo dõi {qty(document.totalEa,"EA")} · {qty(document.totalKg,"kg")}</p>
    </div>}
    {mode==="source" && <div className="report-online-select">
      <Button variant="secondary" disabled={!source.data?.items.length || source.isFetching || source.isError}
        onClick={()=>setSelected(previous=>new Map([...previous,...(source.data?.items ?? []).map(lot=>[lot.id,lot.version] as const)]))}>
        Chọn trang này</Button>
      <Button variant="ghost" disabled={!selected.size} onClick={()=>setSelected(new Map())}>Bỏ chọn tất cả</Button>
    </div>}
    {active.isError ? <div role="alert">Chưa tải được danh sách. <Button onClick={()=>void active.refetch()}>Thử lại</Button></div> :
      active.isPending ? <p role="status">Đang tải…</p> : active.data?.totalItems===0 ?
      <p role="status">{mode==="history" && !search ? "Chưa có báo cáo đã lưu." : "Không tìm thấy mục phù hợp."}</p> :
      mode==="history" ? <section className="report-history-list" aria-label="Báo cáo đã tạo">{history.data?.items.map(report=>
        <button key={report.id} className="report-history-card" onClick={() => navigate({ mode: "document", document: report, ...firstPage })}>
          <span className="report-type-icon"><FileText aria-hidden="true"/></span><div><strong>{report.title}</strong>
          <p>{dateLabel(report.periodStart)} – {dateLabel(report.periodEnd)}</p><small>Chốt {dateLabel(report.asOf)} · {report.rowCount} lô</small></div><ChevronRight aria-hidden="true"/></button>)}</section> :
      <section aria-label={mode==="source" ? "Danh mục lô" : "Lô đã chốt"}>{lotRows?.map(lot=><ReportLotRow key={lot.id} lot={lot} date={asOf!}
        {...(mode==="source" ? { checked:selected.has(lot.id), toggle:()=>toggle(lot.id,lot.version) } : {})}/>)}</section>}
    {page>1 || pages>1 ? <nav aria-label="Phân trang báo cáo" className="report-online-paging">
      <Button variant="secondary" disabled={page<=1} onClick={() => updatePosition({ page: page - 1 })}>Trang trước</Button>
      <span>Trang {page}{pages>0 && " / "+pages}</span>
      <Button variant="secondary" disabled={page>=pages} onClick={() => updatePosition({ page: page + 1 })}>Trang sau</Button></nav> : null}
    {mode==="source" && <StoreActionDock label="Thao tác báo cáo" summary={<span aria-live="polite">{selected.size ? selected.size+" lô đã chọn" : "Chọn lô cần báo cáo"}</span>}>
      <Button disabled={!selected.size || selected.size>1000 || !period || source.isError}
        onClick={()=>{ if (period && asOf) { setConfirmation({period,date:asOf}); setNaming(true); } }}>Tạo bản báo cáo</Button>
      {selected.size>1000 && <span role="alert">Mỗi báo cáo tối đa 1.000 lô.</span>}
    </StoreActionDock>}
  </>;
  return <StorePageLayout className="store-report-page report-online"><StorePageHero header={{ title:suspended || denied ? "Báo cáo" : heading ?? "Báo cáo DATE", subtitle:"Lô theo dõi DATE",
      ...(mode!=="menu" ? {onBack:back,backLabel:mode==="document" ? "Về lịch sử" : "Về loại báo cáo"} : {}) }}/>
    <StorePageSurface className="store-report-page-cap"><div className="date-report report-hub">
      {suspended || denied ? <p role="status">Đang xác minh quyền báo cáo…</p> : <>
        {mode==="menu" && <header className="date-report-heading"><div><h2>Loại báo cáo</h2></div>
          <button className="report-history-entry" onClick={() => navigate({ mode: "history", ...firstPage })}><History size={18} aria-hidden="true"/>Lịch sử</button></header>}
        {error && !naming && <p role="alert">{error}</p>}{content}</>}
    </div></StorePageSurface>
    <StoreSheet open={naming && !suspended && !denied} onOpenChange={open=>{if (!saving) setNaming(open);}} title="Tạo báo cáo" description={confirmation ? periodLabel(confirmation.period) : ""}>
      <form className="report-online-form" onSubmit={event=>{event.preventDefault(); void save();}}>
        <Field label="Tên báo cáo" htmlFor="date-report-title"><Input id="date-report-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={120} disabled={saving}/></Field>
        <p>{confirmation && periodLabel(confirmation.period)}<br/>{selected.size} lô · Ngày chốt {confirmation && dateLabel(confirmation.date)}</p>
        {error && <p role="alert">{error}</p>}<Button type="submit" disabled={saving || !title.trim()}>{saving ? "Đang lưu…" : "Lưu báo cáo"}</Button>
      </form></StoreSheet>
  </StorePageLayout>;
}

function ReportLotRow({lot,date,checked,toggle}:{lot:DateLot; date:LocalDate; checked?:boolean; toggle?:()=>void}) {
  const phase = assessDateLot({date:lot.expiresOn as LocalDate,manufactured:lot.manufacturedOn ? dateLabel(lot.manufacturedOn) : undefined},date).phase;
  const name = <strong>{lot.productName}</strong>;
  return <article className="report-online-row" data-selected={checked || undefined}>
    <div className="report-online-lot-title">{toggle ? <label>
      <input type="checkbox" checked={checked} onChange={toggle} aria-label={`Chọn ${lot.productName}, SKU ${lot.skuCode}, lô ${lot.lotCode ?? "chưa có mã"}`}/>{name}
    </label> : name}<b>{qty(lot.remainingQuantity,lot.unit)}<small>Còn theo dõi</small></b></div>
    <span className="report-online-identifiers">SKU {lot.skuCode}{lot.lotCode && " · Lô "+lot.lotCode}</span>
    <div className="report-online-badges"><DateConditionLabel phase={phase}/><DateProcessingLabel status={lot.processingStatus==="RESOLVED" ? "resolved" : "open"}/></div>
    <div className="report-online-facts"><span>NSX {lot.manufacturedOn ? dateLabel(lot.manufacturedOn) : "—"} · HSD {dateLabel(lot.expiresOn)}</span>
      <span>Theo dõi {qty(lot.trackedQuantity,lot.unit)} · Đã xử lý {qty(lot.processedQuantity,lot.unit)}</span></div>
  </article>;
}

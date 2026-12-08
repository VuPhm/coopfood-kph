import { ArrowLeft, ArrowRight, CalendarClock, ChevronRight, ClipboardList, Clock3, FileText, MapPin, ScanBarcode, TriangleAlert } from "lucide-react";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { KphKind } from "@coopfood-kph/kph-rules";
import { Modal } from "./controls";
import { Attention, DateList, LotDetail, ReportDetail, Reports } from "./date";
import { History } from "./history";
import { KphDetail, KphForm, ReviewDraft } from "./kph";
import { activeLots, businessDay, checkDraft, kphFixture, lots, lotsNeedingAttention, mayReview, newDraft, reports, roles, submitDraft, type KphRecord, type Role } from "./model";
import { href, useNavigation, type Page, type Route } from "./navigation";
import { emptyShelf, Shelf, useShelfHistory } from "./shelf";
import "./foundation.css";
import "./store.css";
import "./kph.css";

type Go = ReturnType<typeof useNavigation>["navigate"];

function Link({ page, id, go, className, current, children }: {
  page: Page; id: string; go: Go; className?: string; current?: boolean; children: ReactNode;
}) {
  const route = { page };
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(route, { opener: id });
  }
  return <a className={className} id={id} href={href(route)} aria-current={current ? "page" : undefined} onClick={follow}>{children}</a>;
}

const tools = [
  { page: "kph", title: "Lập phiếu KPH", text: "Ghi nhận hàng không phù hợp", icon: ScanBarcode },
  { page: "shelf", title: "Tra hạn lùi", text: "Tính mốc cảnh báo và hạn lùi", icon: Clock3 },
] as const;
const dateLinks = [
  { page: "date", title: "Theo dõi lô DATE", navLabel: "Lô theo dõi", value: activeLots.length, unit: "lô", icon: CalendarClock, tone: "green" },
  { page: "attention", title: "Cần chú ý", navLabel: "Cần chú ý", value: lotsNeedingAttention.length, unit: "lô", icon: TriangleAlert, tone: "orange" },
  { page: "reports", title: "Báo cáo kỳ DATE", navLabel: "Báo cáo kỳ", value: reports.length, unit: "kỳ", icon: FileText, tone: "blue" },
] as const;

function Home({ go }: { go: Go }) {
  return <div className="home">
    <h1 id="page-home" tabIndex={-1}>Vận hành cửa hàng</h1>
    <div className="tool-grid">{tools.map(({ page, title, text, icon: Icon }) =>
      <Link page={page} go={go} className="tool-card" id={"home-" + page} key={page}>
        <span className="tool-symbol"><Icon aria-hidden /></span>
        <span className="tool-copy"><strong>{title}</strong><span>{text}</span></span>
        <ArrowRight className="tool-arrow" size={19} aria-hidden />
      </Link>,
    )}</div>
    <section className="date-overview" aria-labelledby="home-date-title">
      <h2 id="home-date-title">Quản lý DATE</h2>
      <ul className="plain-list">{dateLinks.map(({ page, title, value, unit, icon: Icon, tone }) => <li key={page}>
        <Link page={page} go={go} className="home-row" id={"home-" + page}>
          <span className="row-icon" data-tone={tone}><Icon size={19} aria-hidden /></span>
          <strong>{title}</strong>
          <span className="home-metric"><b>{value}</b> {unit}</span>
          <ChevronRight size={17} aria-hidden />
        </Link>
      </li>)}</ul>
    </section>
    <Link page="history" go={go} className="home-history" id="home-history">
      <ClipboardList size={19} aria-hidden /> Lịch sử phiếu KPH <ChevronRight size={17} aria-hidden />
    </Link>
  </div>;
}

function DateNavigation({ current, go }: { current: Page; go: Go }) {
  return <nav className="date-navigation" aria-label="Các màn DATE">
    {dateLinks.map(({ page, navLabel }) => <Link page={page} key={page} id={"date-nav-" + page} go={go} current={current === page}>
      {navLabel}
    </Link>)}
  </nav>;
}

function StoreHeader({ route, go }: { route: Route; go: Go }) {
  const surface = route.page === "home" ? "dark" : "light";
  return <header className="app-header" data-surface={surface}>
    <div className="header-inner">
      <div className="identity">
        <img className="brand-logo" alt="Co.op Food" width={598} height={246}
          src={import.meta.env.BASE_URL + "brand/coopfood-logo-" + surface + ".png"} />
        <span><MapPin size={14} aria-hidden /> Nguyễn Kiệm</span>
      </div>
      {route.page !== "home" && <Link page="home" id="header-home" go={go} className="back-link">
        <ArrowLeft size={18} aria-hidden /> Trang đầu
      </Link>}
    </div>
  </header>;
}

function StoreApp() {
  const { route, navigate, close } = useNavigation();
  const [today] = useState(businessDay);
  const [role, setRole] = useState<Role>("employee");
  const [draft, setDraft] = useState(newDraft);
  const [draftVersion, setDraftVersion] = useState(0);
  const [records, setRecords] = useState(() => kphFixture(today));
  const [historyKind, setHistoryKind] = useState<KphKind>("TPCN");
  const [historyVersion, setHistoryVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const [shelf, setShelf] = useState(emptyShelf);
  const shelfHistory = useShelfHistory(shelf, today);
  const submitting = useRef(false);
  const { page, overlay } = route;
  const shelfProps = { input: shelf, onInput: setShelf, today, history: shelfHistory };

  function openHistory() {
    if (draft.kind !== historyKind) {
      setHistoryKind(draft.kind);
      setHistoryVersion(version => version + 1);
    }
    navigate({ page: "history" }, { opener: "kph-history-link" });
  }

  function send() {
    if (submitting.current || Object.keys(checkDraft(draft)).length) return;
    submitting.current = true;
    const record = submitDraft(draft, today, role);
    setRecords(previous => [record, ...previous]);
    setDraft(newDraft(draft.kind));
    setDraftVersion(version => version + 1);
    setHistoryKind(record.kind);
    setHistoryVersion(version => version + 1);
    setNotice("Đã gửi phiếu và đang chờ duyệt.");
    navigate({ page: "history", overlay: { kind: "record", id: record.id } }, { replace: true });
  }

  function openRecord(record: KphRecord) {
    setNotice("");
    navigate({ page: "history", overlay: { kind: "record", id: record.id } }, { opener: "history-" + record.id });
  }

  function review(record: KphRecord, status: "APPROVED" | "REJECTED") {
    if (!mayReview(role) || record.status !== "PENDING") return;
    setRecords(previous => previous.map(item => item.id === record.id && item.status === "PENDING"
      ? { ...item, status, reviewer: roles[role] + " mẫu" } : item));
    setNotice(status === "APPROVED" ? "Đã duyệt phiếu." : "Đã ghi nhận không duyệt.");
  }

  function openLot(source: "date" | "attention", id: string) {
    navigate({ page: source, overlay: { kind: "lot", id } }, { opener: source + "-" + id });
  }

  const record = overlay?.kind === "record" ? records.find(item => item.id === overlay.id) : undefined;
  const lot = overlay?.kind === "lot" ? lots.find(item => item.id === overlay.id && item.remaining > 0) : undefined;
  const report = overlay?.kind === "report" ? reports.find(item => item.id === overlay.id) : undefined;
  const reviewReady = overlay?.kind === "review" && !Object.keys(checkDraft(draft)).length;

  return <>
    <StoreHeader route={route} go={navigate} />
    <main className={"app-main screen-" + page}>
      {page === "home" && <Home go={navigate} />}
      {dateLinks.some(destination => destination.page === page) && <DateNavigation current={page} go={navigate} />}
      <div hidden={page !== "kph"}>
        <KphForm key={draftVersion} active={page === "kph"} draft={draft} onDraft={setDraft} date={today}
          onReview={() => {
            submitting.current = false;
            navigate({ page: "kph", overlay: { kind: "review" } }, { opener: "review-open" });
          }}
          onShelf={() => navigate({ page: "kph", overlay: { kind: "shelf" } }, { opener: "kph-shelf-link" })}
          onHistory={openHistory} />
      </div>
      <div hidden={page !== "history"}>
        <History key={historyVersion} active={page === "history"} records={records} role={role} onRole={setRole} kind={historyKind}
          onKind={setHistoryKind} today={today} onOpen={openRecord} />
      </div>
      {page === "shelf" && <Shelf {...shelfProps} />}
      <div hidden={page !== "date"}><DateList onOpen={id => openLot("date", id)}
        tool={<Link page="shelf" id="date-shelf" go={navigate} className="date-tool"><Clock3 size={17} aria-hidden /> Tra hạn lùi</Link>} /></div>
      <div hidden={page !== "attention"}><Attention onOpen={id => openLot("attention", id)} /></div>
      <div hidden={page !== "reports"}><Reports onOpen={id =>
        navigate({ page: "reports", overlay: { kind: "report", id } }, { opener: "reports-" + id })} /></div>
    </main>
    {reviewReady && <ReviewDraft draft={draft} date={today} onClose={() => close()} onEdit={close} onSend={send} />}
    {overlay?.kind === "shelf" && <Shelf {...shelfProps} onReturn={() => close()} />}
    {record && <KphDetail key={record.id} record={record} canReview={mayReview(role)} notice={notice}
      onClose={() => close(undefined, "history-" + record.id)} onReview={status => review(record, status)} />}
    {lot && <LotDetail key={lot.id} lot={lot} onClose={() => close()} />}
    {report && <ReportDetail key={report.id} report={report} onClose={() => close()} />}
    {overlay && !reviewReady && overlay.kind !== "shelf" && !record && !lot && !report &&
      <Modal title="Không có dữ liệu để mở" onClose={() => close()} returnFocus={false}>
        <p>Phiếu mẫu và bản nháp chỉ tồn tại trong phiên hiện tại.</p>
      </Modal>}
  </>;
}

createRoot(document.getElementById("root")!).render(<StoreApp />);

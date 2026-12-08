import { ChevronDown, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { displayDate, Facts, Modal } from "./controls";
import { activeLots, attentionCategory, dateReference, formatQuantity, lotAssessment, lotLabels, lotsNeedingAttention, reports, store, type Lot } from "./model";

const attentionOrder = ["EXPIRED", "DANGER", "WARNING", "REMINDER"] as const;
const tone = { EXPIRED: "red", DANGER: "red", WARNING: "orange", REMINDER: "blue", SAFE: "green", UNKNOWN: "gray" };

function DateRow({ id, title, metadata, amount, timing, status, onOpen }: {
  id: string; title: string; metadata: string; amount: string; timing?: string;
  status?: keyof typeof lotLabels; onOpen: () => void;
}) {
  return <li>
    <button className="list-row date-row" id={id} type="button" onClick={onOpen}>
      <span className="row-main">
        <strong>{title}</strong>
        <span className="row-meta">{metadata}</span>
        {status && <span className="badge" data-tone={tone[status]}>{lotLabels[status]}</span>}
      </span>
      <span className="row-side">
        {timing && <span className="row-meta">{timing}</span>}
        <strong>{amount}</strong>
      </span>
      <ChevronRight size={17} aria-hidden />
    </button>
  </li>;
}

function LotRow({ lot, source, category, open }: {
  lot: Lot; source: "date" | "attention"; category?: typeof attentionOrder[number]; open: (id: string) => void;
}) {
  const reminder = category === "REMINDER";
  const status = source === "date" || reminder ? lotAssessment(lot).status : undefined;
  return <DateRow id={source + "-" + lot.id} title={lot.name} metadata={"Lô " + lot.code}
    amount={formatQuantity(lot.remaining, lot.unit)} status={status}
    timing={reminder ? "Báo lại " + displayDate(lot.remindOn) : "HSD " + displayDate(lot.hsd)} onOpen={() => open(lot.id)} />;
}

function DateHeading({ page, title, count, action }: {
  page: "date" | "attention"; title: string; count: string; action?: ReactNode;
}) {
  return <div className="page-heading">
    <div>
      <h1 id={"page-" + page} tabIndex={-1}>{title}</h1>
      <p>{count} · Mốc mẫu <time dateTime={dateReference}>{displayDate(dateReference)}</time></p>
    </div>
    {action}
  </div>;
}

export function DateList({ onOpen, tool }: { onOpen: (id: string) => void; tool: ReactNode }) {
  return <>
    <DateHeading page="date" title="Theo dõi lô DATE" count={activeLots.length + " lô"} action={tool} />
    <ul className="panel plain-list divided">{activeLots.map(lot => <LotRow key={lot.id} lot={lot} source="date" open={onOpen} />)}</ul>
  </>;
}

export function Attention({ onOpen }: { onOpen: (id: string) => void }) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  return <>
    <DateHeading page="attention" title="Cần chú ý" count={lotsNeedingAttention.length + " lô"} />
    <div className="attention-list">{attentionOrder.map(category => {
      const rows = lotsNeedingAttention.filter(lot => attentionCategory(lot) === category);
      if (!rows.length) return null;
      const expanded = !collapsed.has(category);
      return <section className="attention-group" key={category} aria-labelledby={"label-" + category}>
        <h2><button id={"label-" + category} className="group-button" type="button" aria-expanded={expanded}
          aria-controls={"lots-" + category}
          onClick={() => setCollapsed(previous => {
            const next = new Set(previous);
            if (next.has(category)) next.delete(category);
            else next.add(category);
            return next;
          })}>
          <span className="attention-state" data-tone={tone[category]}>{lotLabels[category]}</span><span className="count">{rows.length}</span>
          <ChevronDown size={17} aria-hidden />
        </button></h2>
        <ul id={"lots-" + category} hidden={!expanded} className="panel plain-list divided">
          {rows.map(lot => <LotRow key={lot.id} lot={lot} source="attention" category={category} open={onOpen} />)}
        </ul>
      </section>;
    })}</div>
  </>;
}

export function LotDetail({ lot, onClose }: { lot: Lot; onClose: () => void }) {
  const { status, timeline, elapsed } = lotAssessment(lot);
  return <Modal title={lot.name} onClose={onClose} returnFocus={false}>
    <div className="lot-summary">
      <div data-tone={tone[status]}>
        <span>Hạn sử dụng</span><strong>{displayDate(lot.hsd)}</strong><b>{lotLabels[status]}</b>
      </div>
      <div><span>Còn theo dõi</span><strong>{formatQuantity(lot.remaining, lot.unit)}</strong></div>
    </div>
    <Facts rows={[
      ...(lot.remindOn ? [["Báo lại", displayDate(lot.remindOn)] as const] : []),
      ["Mã lô", lot.code], ["SKU", lot.sku], ["Ngày sản xuất", lot.nsx ? displayDate(lot.nsx) : "Thiếu NSX"],
      ["Lượng theo dõi", formatQuantity(lot.tracked, lot.unit)], ["Đã xử lý", formatQuantity(lot.processed, lot.unit)],
    ]} />
    {timeline && <section className="detail-section">
      <h3>Mốc theo dõi</h3>
      <Facts rows={[
        ["Mốc cảnh báo", timeline.warningDate ? displayDate(timeline.warningDate) : "Không có mốc cảnh báo"],
        ["Hạn lùi", displayDate(timeline.withdrawalDate)], ["Đã qua", elapsed + "% thời hạn"],
      ]} />
    </section>}
  </Modal>;
}

type Report = typeof reports[number];

export function Reports({ onOpen }: { onOpen: (id: string) => void }) {
  return <>
    <div className="page-heading"><h1 id="page-reports" tabIndex={-1}>Báo cáo kỳ DATE</h1></div>
    <ul className="panel plain-list divided">{reports.map(report =>
      <DateRow key={report.id} id={"reports-" + report.id} title={report.title}
        metadata={"Chốt " + report.closed} amount={report.totals} onOpen={() => onOpen(report.id)} />,
    )}</ul>
  </>;
}

export function ReportDetail({ report, onClose }: { report: Report; onClose: () => void }) {
  return <Modal title={report.title} onClose={onClose} returnFocus={false}>
    <div className="result-value"><span>Tổng lượng</span><strong>{report.totals}</strong></div>
    <Facts rows={[
      ["Cửa hàng", store.storeName], ["Kỳ báo cáo", report.from + " – " + report.to],
      ["Ngày chốt", report.closed],
    ]} />
    <section className="detail-section"><h3>Lô trong báo cáo</h3>
      <ul className="plain-list divided">{report.rows.map(row => <li className="report-detail-row" key={row.code}>
        <div><strong>{row.product}</strong><span className="row-meta">Lô {row.code}</span></div><strong>{row.quantity}</strong>
      </li>)}</ul>
    </section>
  </Modal>;
}

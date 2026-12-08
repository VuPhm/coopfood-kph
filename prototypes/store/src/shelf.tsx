import { ArrowLeft, History, RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  calculateShelfLife, daysBetween, expiryFromDays, expiryFromMonths, manufactureFromDays, manufactureFromMonths,
  parseDisplayDate, type LocalDate,
} from "@coopfood-kph/kph-rules";
import { DateField, displayDate, Facts, Field, Modal } from "./controls";
import { lotLabels } from "./model";

const modeNames = { dates: "NSX và HSD", fromStart: "NSX và thời hạn", fromEnd: "HSD và thời hạn" };
type Mode = keyof typeof modeNames;
export type ShelfInput = { mode: Mode; nsx: string; hsd: string; duration: string; unit: "days" | "months" };
export const emptyShelf: ShelfInput = { mode: "dates", nsx: "", hsd: "", duration: "", unit: "days" };
type ShelfResult = NonNullable<ReturnType<typeof evaluate>["result"]>;
type ShelfEntry = { input: ShelfInput; result: ShelfResult };

function evaluate(input: ShelfInput, today: LocalDate, touched?: ReadonlySet<string>) {
  const errors: Record<string, string> = {};
  function parse(value: string, key: string) {
    if (!value) return undefined;
    try { return parseDisplayDate(value); }
    catch {
      if (value.length >= 10 || touched?.has(key)) errors[key] = "Nhập ngày hợp lệ theo dd/mm/yyyy.";
      return undefined;
    }
  }
  let nsx = input.mode === "fromEnd" ? undefined : parse(input.nsx, "shelf-nsx");
  let hsd = input.mode === "fromStart" ? undefined : parse(input.hsd, "shelf-hsd");
  if (input.mode !== "dates") {
    const amount = Number(input.duration);
    if (input.duration && (!/^\d+$/.test(input.duration.trim()) || amount < 1 || !Number.isSafeInteger(amount))) {
      errors["shelf-duration"] = "Nhập số nguyên lớn hơn 0.";
    } else if (input.duration && (nsx || hsd)) {
      try {
        if (nsx) hsd = input.unit === "days" ? expiryFromDays(nsx, amount) : expiryFromMonths(nsx, amount);
        else if (hsd) nsx = input.unit === "days" ? manufactureFromDays(hsd, amount) : manufactureFromMonths(hsd, amount);
      } catch {
        errors["shelf-duration"] = "Thời hạn nằm ngoài khoảng ngày có thể tính.";
      }
    }
  }
  if (!nsx || !hsd) return { errors };
  try {
    const timeline = calculateShelfLife(nsx, hsd, today);
    return { errors, result: { nsx, hsd, ...timeline, remaining: daysBetween(today, hsd) } };
  } catch {
    const key = input.mode === "dates" ? "shelf-hsd" : "shelf-duration";
    errors[key] = hsd <= nsx ? "HSD phải sau NSX." : "Thời hạn nằm ngoài khoảng ngày có thể tính.";
    return { errors };
  }
}

export function useShelfHistory(input: ShelfInput, today: LocalDate) {
  const [history, setHistory] = useState<ShelfEntry[]>([]);
  useEffect(() => {
    const result = evaluate(input, today).result;
    if (!result) return;
    const key = JSON.stringify(input);
    const timer = window.setTimeout(() => {
      setHistory(previous => {
        if (JSON.stringify(previous[0]?.input) === key) return previous;
        return [{ input, result }, ...previous.filter(item => JSON.stringify(item.input) !== key)].slice(0, 20);
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [input, today]);
  return history;
}

function hsdSummary(remaining: number) {
  if (remaining < 0) return "Quá HSD " + Math.abs(remaining) + " ngày";
  if (remaining === 0) return "HSD hôm nay";
  return "Còn " + remaining + " ngày đến HSD";
}

export function Shelf({ input, onInput, today, history, onReturn }: {
  input: ShelfInput; onInput: (input: ShelfInput) => void; today: LocalDate;
  history: readonly ShelfEntry[]; onReturn?: () => void;
}) {
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyOpener = useRef<HTMLButtonElement>(null);
  const historyContent = useRef<HTMLElement>(null);
  const quick = Boolean(onReturn);
  const { result, errors } = evaluate(input, today, touched);
  const durationError = errors["shelf-duration"];

  useLayoutEffect(() => {
    if (historyOpen && quick) historyContent.current?.focus({ preventScroll: true });
  }, [historyOpen, quick]);

  function closeHistory() {
    setHistoryOpen(false);
    if (onReturn) requestAnimationFrame(() => historyOpener.current?.focus({ preventScroll: true }));
  }

  function restore(entry: ShelfEntry) {
    setTouched(new Set());
    onInput(entry.input);
    setHistoryOpen(false);
    requestAnimationFrame(() => document.getElementById("shelf-mode")?.focus());
  }

  const body = <>
    <div className="shelf-grid">
      <section className="panel form-section shelf-inputs" aria-label="Thông tin tra hạn lùi"
        onBlur={event => {
          const id = event.target.id;
          if (!id || touched.has(id)) return;
          setTouched(previous => new Set([...previous, id]));
        }}>
        <Field id="shelf-mode" label="Cách tra">
          <select id="shelf-mode" value={input.mode} onChange={event => onInput({ ...input, mode: event.currentTarget.value as Mode })}>
            {Object.entries(modeNames).map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
          </select>
        </Field>
        {input.mode !== "fromEnd" && <DateField id="shelf-nsx" label="Ngày sản xuất (NSX)" value={input.nsx}
          error={errors["shelf-nsx"]} reserveError onChange={value => onInput({ ...input, nsx: value })} />}
        {input.mode !== "fromStart" && <DateField id="shelf-hsd" label="Hạn sử dụng (HSD)" value={input.hsd}
          error={errors["shelf-hsd"]} reserveError onChange={value => onInput({ ...input, hsd: value })} />}
        {input.mode !== "dates" && <div className="form-grid">
          <Field id="shelf-duration" label="Thời hạn">
            <input id="shelf-duration" inputMode="numeric" value={input.duration}
              aria-invalid={Boolean(durationError)} aria-describedby={durationError ? "shelf-duration-error" : undefined}
              onChange={event => onInput({ ...input, duration: event.currentTarget.value })} />
          </Field>
          <Field id="shelf-unit" label="Đơn vị">
            <select id="shelf-unit" value={input.unit} onChange={event => onInput({ ...input, unit: event.currentTarget.value as ShelfInput["unit"] })}>
              <option value="days">Ngày</option><option value="months">Tháng</option>
            </select>
          </Field>
          <p id="shelf-duration-error" className="field-error" data-reserved="true" aria-hidden={!durationError || undefined}>{durationError}</p>
        </div>}
      </section>

      <section className="panel form-section" aria-labelledby="shelf-result">
        <div className="section-heading shelf-result-heading">
          <h2 id="shelf-result">Kết quả</h2>
          <button type="button" ref={historyOpener} className="text-button" onClick={() => setHistoryOpen(true)}>
            <History size={17} aria-hidden /> Lịch sử tra
          </button>
        </div>
        <div className="result-value" aria-live="polite">
          <span>Hạn lùi</span><strong>{displayDate(result?.withdrawalDate)}</strong>
          <div className="shelf-result-status">
            {result ? <>
              <span className="badge" data-tone={result.status === "SAFE" ? "green" : result.status === "WARNING" ? "orange" : "red"}>{lotLabels[result.status]}</span>
              <span>{hsdSummary(result.remaining)}</span>
            </> : <span>Nhập đủ thông tin để tính.</span>}
          </div>
        </div>
        <Facts rows={[
          ["NSX", displayDate(result?.nsx)], ["HSD", displayDate(result?.hsd)],
          ["Thời hạn sử dụng", result ? result.shelfLifeDays + " ngày" : "—"],
          ["Mốc cảnh báo", result ? (result.warningDate ? displayDate(result.warningDate) : "Không có mốc cảnh báo") : "—"],
        ]} />
      </section>
    </div>
  </>;

  const historyList = <section ref={historyContent} tabIndex={-1} aria-label="Các lần tra trong phiên">
    {history.length === 0 ? <p className="muted">Chưa có lần tra nào trong phiên này.</p>
      : <ul className="plain-list shelf-history">{history.map(entry => <li key={JSON.stringify(entry.input)}>
        <div>
          <strong>Hạn lùi {displayDate(entry.result.withdrawalDate)}</strong>
          <span>{modeNames[entry.input.mode]} · HSD {displayDate(entry.result.hsd)}</span>
        </div>
        <button type="button" onClick={() => restore(entry)}><RotateCcw size={17} aria-hidden /> Tra lại</button>
      </li>)}</ul>}
  </section>;

  return onReturn ? <Modal title={historyOpen ? "Lịch sử tra trong phiên" : "Tra hạn lùi"} onClose={onReturn}
    onBack={historyOpen ? closeHistory : undefined} backLabel="Về tra hạn lùi" wide returnFocus={false}
    footer={!historyOpen && <button className="primary" type="button" onClick={onReturn}>
      <ArrowLeft size={17} aria-hidden /> Về phiếu đang lập
    </button>}>
    {historyOpen ? historyList : body}
  </Modal> : <>
    <div className="page-heading"><h1 id="page-shelf" tabIndex={-1}>Tra hạn lùi</h1></div>
    {body}
    {historyOpen && <Modal title="Lịch sử tra trong phiên" opener={historyOpener.current} onClose={closeHistory}>
      {historyList}
    </Modal>}
  </>;
}

import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Image as ImageIcon, Trash2, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { formatDisplayDate, parseDisplayDate, type KphKind } from "@coopfood-kph/kph-rules";
import { kindNames, type Photo } from "./model";

export function Field({ id, label, error, reserveError, children }: {
  id: string; label: string; error?: string; reserveError?: boolean; children: ReactNode;
}) {
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {children}
    {(error || reserveError) && <p className="field-error" id={id + "-error"}
      data-reserved={reserveError || undefined} aria-hidden={!error || undefined}>{error}</p>}
  </div>;
}

export function KindPicker({ value, onChange, counts }: {
  value: KphKind; onChange: (kind: KphKind) => void; counts?: Record<KphKind, number>;
}) {
  const name = useId();
  return <fieldset className="kind-picker" data-compact={Boolean(counts)}>
    <legend className={counts ? "visually-hidden" : undefined}>Loại phiếu</legend>
    <div className="kind-options">
      {(["TPCN", "TPTS"] as const).map(kind => <label key={kind} className="kind-option">
        <input type="radio" name={name} value={kind} checked={value === kind} onChange={() => onChange(kind)} />
        <span><strong>{kind}</strong><span>{counts ? counts[kind] : kindNames[kind]}</span></span>
      </label>)}
    </div>
  </fieldset>;
}

export function DateField({ id, label, value, onChange, error, reserveError }: {
  id: string; label: string; value: string; onChange: (value: string) => void; error?: string; reserveError?: boolean;
}) {
  let calendarValue = "";
  try { calendarValue = parseDisplayDate(value); } catch { /* Partial keyboard input. */ }
  return <Field id={id} label={label} error={error} reserveError={reserveError}>
    <div className="date-field">
      <input id={id} type="text" inputMode="numeric" placeholder="dd/mm/yyyy" value={value}
        aria-invalid={Boolean(error)} aria-describedby={error ? id + "-error" : undefined}
        onChange={event => onChange(event.currentTarget.value.replace(/^(\d{2})(\d{2})(\d{4})$/, "$1/$2/$3"))} />
      <label className="calendar-control">
        <CalendarDays size={19} aria-hidden />
        <input type="date" aria-label={"Chọn " + label.toLowerCase() + " trên lịch"} value={calendarValue}
          onChange={event => {
            const [year, month, day] = event.currentTarget.value.split("-");
            onChange(year && month && day ? [day, month, year].join("/") : "");
          }} />
      </label>
    </div>
  </Field>;
}

export function Modal({
  title, onClose, onBack, backLabel = "Về phiếu", children, footer, wide = false, centered = false, busy = false, returnFocus = true, opener, initialFocus,
}: {
  title: string; onClose: () => void; onBack?: () => void; backLabel?: string; children: ReactNode; footer?: ReactNode;
  wide?: boolean; centered?: boolean; busy?: boolean; returnFocus?: boolean; opener?: HTMLElement | null; initialFocus?: RefObject<HTMLElement | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const element = dialog.current!;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const origin = opener ?? focused;
    element.showModal();
    initialFocus?.current?.focus({ preventScroll: true });
    return () => {
      element.close();
      if (returnFocus && origin?.isConnected && !origin.closest("[hidden]")) origin.focus({ preventScroll: true });
    };
  }, [opener, returnFocus, initialFocus]);

  useLayoutEffect(() => { pane.current?.scrollTo(0, 0); }, [title]);

  function dismiss() {
    if (!busy) (onBack ?? onClose)();
  }

  return <dialog ref={dialog} className={wide ? "modal modal-wide" : "modal"}
    data-centered={centered || undefined} aria-labelledby={heading}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const { top, left, bottom, right } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dismiss();
    }}>
    <div className="modal-frame" aria-busy={busy || undefined}>
      <div className="modal-heading">
        {onBack && <button className="icon-button" type="button" aria-label={backLabel} onClick={onBack} autoFocus><ArrowLeft size={20} aria-hidden /></button>}
        <h2 id={heading}>{title}</h2>
        {!onBack && <button className="icon-button" type="button" aria-label="Đóng" onClick={onClose} disabled={busy} autoFocus={!initialFocus}><X size={20} aria-hidden /></button>}
      </div>
      <div className="modal-content" ref={pane}>{children}</div>
      {footer && <div className="modal-actions action-bar">{footer}</div>}
    </div>
  </dialog>;
}

type PhotoViewProps = { photos: readonly Photo[]; index: number; onIndex: (index: number) => void };

export function PhotoViewer({ photos, index, onIndex, onClose, opener }: PhotoViewProps & { onClose: () => void; opener?: HTMLElement | null }) {
  return <Modal title="Ảnh minh chứng" onClose={onClose} opener={opener}
    footer={<PhotoPager index={index} count={photos.length} onIndex={onIndex} />}>
    <PhotoContent photo={photos[index]!} />
  </Modal>;
}

export function PhotoContent({ photo }: { photo: Photo }) {
  return <figure className="photo-view">
    <img src={photo.src} alt={photo.name} />
    <figcaption title={photo.name} aria-hidden="true">{photo.name}</figcaption>
  </figure>;
}

export function PhotoPager({ index, count, onIndex }: {
  index: number; count: number; onIndex: (index: number) => void;
}) {
  return <div className="photo-controls">
    <button className="icon-button" type="button" aria-label="Ảnh trước" aria-disabled={index === 0}
      onClick={() => { if (index > 0) onIndex(index - 1); }}><ChevronLeft size={20} aria-hidden /></button>
    <output aria-label="Vị trí ảnh" aria-live="polite">{index + 1} / {count}</output>
    <button className="icon-button" type="button" aria-label="Ảnh tiếp theo" aria-disabled={index === count - 1}
      onClick={() => { if (index < count - 1) onIndex(index + 1); }}><ChevronRight size={20} aria-hidden /></button>
  </div>;
}

export function Facts({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return <dl className="facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function Evidence({ photos, onOpen, onRemove, idPrefix, reserveSlots }: {
  photos: readonly Photo[]; onOpen: (index: number, opener: HTMLButtonElement) => void; onRemove?: (photo: Photo) => void; idPrefix: string; reserveSlots?: boolean;
}) {
  const slots = reserveSlots ? Array.from({ length: 3 }, (_, index) => photos[index]) : photos;
  return <ul className="evidence-grid plain-list" data-reserved={reserveSlots || undefined}>{slots.map((photo, index) => {
    if (!photo) return <li className="evidence-empty" key={"slot-" + index} aria-hidden="true">
      <ImageIcon size={20} />
    </li>;
    const label = "Ảnh " + (index + 1);
    return <li className="evidence-tile" key={photo.id}>
      <button type="button" className="evidence-open" id={idPrefix + index} aria-label={"Xem ảnh " + (index + 1)}
        onClick={event => onOpen(index, event.currentTarget)}>
        <img src={photo.src} alt="" loading="lazy" />
        {!onRemove && <span>{label}</span>}
      </button>
      {onRemove && <div className="evidence-caption">
        <span>{label}</span>
        <button type="button" className="icon-button evidence-remove" aria-label={"Bỏ ảnh " + (index + 1)}
          onClick={() => onRemove(photo)}><Trash2 size={17} aria-hidden /></button>
      </div>}
    </li>;
  })}</ul>;
}

export function displayDate(date: Parameters<typeof formatDisplayDate>[0] | undefined) {
  return date ? formatDisplayDate(date) : "—";
}

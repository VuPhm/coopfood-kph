import { useMemo } from "react";
import type { ReactNode } from "react";
import { Button } from "@coopfood-kph/ui";
import { Bell, CalendarDays, ChevronDown, ChevronRight } from "lucide-react";
import { ListItemMarker } from "@coopfood-kph/ui";
import { StorePageHero, StorePageLayout, StorePageSurface } from "./store-page-hero";
import { formatDisplayDate, type LocalDate } from "@coopfood-kph/kph-rules";
import type { MockDateLot } from "./store-app-mock";
import type { Screen } from "./store-app-routes";
import { groupDateNotifications, groupOnlineDateNotifications } from "./store-notifications-model";
import type { DateLot } from "./date-api";
import { remainingShelfPercent } from "./store-date-assessment";
import { DateConditionLabel, getDatePhaseTone } from "./store-date-label";
import "./store-notifications.css";

export function StoreNotifications({ navigate, lots, today, onOpenDateLot, online, loading, error, refreshError, loadMoreError, total, hasMore, loadingMore, onLoadMore }: {
  navigate: (screen: Screen) => void; lots: MockDateLot[]; today: LocalDate; onOpenDateLot: (id: string, trigger: HTMLButtonElement) => void;
  online?: { dateLots: DateLot[]; businessDate: LocalDate };
  loading?: boolean; error?: ReactNode; refreshError?: ReactNode; loadMoreError?: ReactNode; total?: number; hasMore?: boolean; loadingMore?: boolean; onLoadMore?: () => void;
}) {
  const groups = useMemo(() => online ? groupOnlineDateNotifications(online.dateLots, online.businessDate) : groupDateNotifications(lots, today), [lots, today, online]);
  const count = groups.reduce((total, group) => total + group.items.length, 0);
  const lotTotal = total ?? count;
  const fallback = loading ? <p role="status">Đang tải thông báo…</p> : error ?? <>
    <span className="store-notifications-icon"><Bell size={30} strokeWidth={1.7} aria-hidden="true" /></span>
    <h2>Chưa có thông báo</h2><p>Cảnh báo và lịch báo lại cần chú ý sẽ xuất hiện tại đây.</p>
    {online ? <Button type="button" onClick={() => navigate("home")}>Mở trang chủ</Button>
      : <button type="button" onClick={() => navigate("home")}>Mở trang chủ</button>}
  </>;
  const showList = !loading && !error && count > 0;
  const heading = <header className="store-notification-module-heading">
    <span className="store-notification-module-icon"><CalendarDays size={22} aria-hidden="true" /></span>
    <div><h2 id="notification-date-title" data-lot-source-heading={online ? "" : undefined} tabIndex={online ? -1 : undefined}>DATE</h2>
      <p>Cảnh báo hạn dùng và lịch báo lại</p></div>
    {showList && <span className="store-notification-total">{online ? lotTotal : count}<span className="sr-only"> lô cần chú ý</span></span>}
  </header>;
  return <StorePageLayout className="store-notifications"><StorePageHero /><StorePageSurface
    className={`store-report-page-cap store-notifications-body${online || showList ? " has-notifications" : ""}`} aria-label="Danh sách thông báo">
    {refreshError ? <div role="alert">{refreshError}</div> : null}
    {online || showList ? <div className="store-notification-groups">
      <section className="store-notification-module" aria-labelledby="notification-date-title">
        {heading}
        {showList ? <div className="store-notification-sections">{groups.map(group => <details key={group.id} open className="store-notification-section" data-notification-group={group.id}>
          <summary><div><h3>{group.title}<span>{group.items.length}</span></h3><p>{group.description}</p></div><ChevronDown size={18} aria-hidden="true" /></summary>
          <div className="store-notification-items">{group.items.map(({ lot, assessment }) => {
            const percent = remainingShelfPercent(assessment);
            const overdueDays = Math.max(0, -(assessment.remainingDays ?? 0));
            return <button key={lot.id} type="button" className="store-notification-item ui-list-marker-card" data-notification-lot={lot.id}
              onClick={event => onOpenDateLot(lot.id, event.currentTarget)}>
              <ListItemMarker variant="bar" tone={getDatePhaseTone(assessment.phase)} />
              <span className="store-notification-item-copy"><strong>{lot.name}</strong>
                <small>SKU {lot.sku} · {lot.lotCode === null ? "Chưa có mã lô" : `Lô ${lot.lotCode ?? lot.id}`}</small>
                <span className="store-notification-item-state">
                  <DateConditionLabel phase={assessment.phase} />
                  {online && <small>HSD {formatDisplayDate(lot.date)}{overdueDays ? ` · Quá hạn ${overdueDays} ngày` : ""}</small>}
                  {lot.monitoring && <small className="store-notification-monitoring">Còn theo dõi {lot.monitoring.remainingQuantity.replace(".", ",")} {lot.monitoring.unit}</small>}
                  {group.id === "reminder" ? <small>Đến lịch báo lại {formatDisplayDate(lot.remindOn!)}</small> : null}
                </span>
              </span>
              <span className="store-notification-item-end">{percent !== null ? <span className="store-notification-percent" data-tone={getDatePhaseTone(assessment.phase)}><small>Còn </small><strong>{percent}%</strong><span className="sr-only"> HSD</span></span> : null}<ChevronRight size={18} aria-hidden="true" /></span>
            </button>;
          })}</div>
        </details>)}</div> : <div className="store-notification-fallback">{fallback}</div>}
      </section>
      {loadMoreError ? <div role="alert">{loadMoreError}</div> : null}
      {online && hasMore ? <p className="store-notification-pagination" role="status">Đang hiển thị {online.dateLots.length} / {lotTotal} lô <Button disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? "Đang tải…" : "Tải thêm"}</Button></p> : null}
    </div> : fallback}
  </StorePageSurface></StorePageLayout>;
}

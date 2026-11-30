import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { daysBetween, formatDisplayDate, type LocalDate } from "@coopfood-kph/kph-rules";
import { Button } from "@coopfood-kph/ui";
import { Bell, ChevronRight, ClipboardList, FilePlus2 } from "lucide-react";
import type { DateApi } from "./date-api";
import { OnlineApiError } from "./online-kph";
import { storeFeatures, type Screen } from "./store-app-routes";
import { StorePageHero, StorePageLayout, StorePageSurface } from "./store-page-hero";
import type { StoreProfile } from "./store-profile";
import type { StoreAccess } from "./store-session-api";
import { useBusinessDate } from "./use-business-date";
import "./store-online-home.css";

type Props = {
  profile: StoreProfile;
  api: DateApi;
  userId: string;
  storeId: string;
  suspended: boolean;
  verifiedAt: number;
  kphCapabilities: StoreAccess["capabilities"];
  navigate: (screen: Screen) => void;
  onOpenDateLot: (id: string, trigger: HTMLButtonElement) => void;
  onOpenExpiredLots: () => void;
  onOpenPendingKph: () => void;
  onSessionExpired: () => void;
};

const queryOptions = { retry: false, gcTime: 0, refetchOnWindowFocus: false } as const;

function denied(error: unknown) {
  return error instanceof OnlineApiError && (error.status === 401 || error.status === 403);
}

export function StoreOnlineHome({
  profile, api, userId, storeId, suspended, verifiedAt, kphCapabilities, navigate,
  onOpenDateLot, onOpenExpiredLots, onOpenPendingKph, onSessionExpired,
}: Props) {
  const today = useBusinessDate();
  const access = useQuery({
    ...queryOptions,
    queryKey: ["date-access", userId, storeId, verifiedAt],
    queryFn: ({ signal }) => api.listStores(signal),
    enabled: !suspended,
  });
  const capabilities = access.isSuccess ? access.data.find(store => store.id === storeId)?.capabilities : undefined;
  const canViewDate = !!capabilities?.includes("VIEW");
  const canCreateKph = kphCapabilities.includes("CREATE");
  const canReviewKph = kphCapabilities.includes("REVIEW");
  const lots = useQuery({
    ...queryOptions,
    queryKey: ["date-lots", userId, storeId, "home-expired", today],
    queryFn: ({ signal }) => api.list(storeId, { phase: "EXPIRED", sort: "expiry", page: 1, pageSize: 3 }, signal),
    enabled: canViewDate && !suspended && !access.isFetching,
  });
  const unauthorized = denied(access.error) || (canViewDate && denied(lots.error));
  const confirmed = access.isSuccess && !access.isFetching && (!canViewDate || (lots.isSuccess && !lots.isFetching));
  const rechecked = useRef(false);
  useEffect(() => {
    // Wait for a definitive authorized result before another denial can trigger a recheck.
    if (confirmed && !suspended) rechecked.current = false;
    if (unauthorized && !suspended && !rechecked.current) {
      rechecked.current = true;
      onSessionExpired();
    }
  }, [confirmed, unauthorized, suspended, onSessionExpired]);

  const page = canViewDate && lots.isSuccess ? lots.data : undefined;
  const tools = storeFeatures.filter(({ screen }) => {
    if (screen === "date") return canViewDate;
    if (screen === "reports") return capabilities?.includes("REPORT");
    if (screen === "kph") return canCreateKph || kphCapabilities.includes("VIEW");
    return true;
  });
  const createKph = canCreateKph && <Button type="button" variant={canReviewKph ? "secondary" : "primary"} disabled={suspended} onClick={() => navigate("kph")}>
    <FilePlus2 size={18} aria-hidden="true" />Lập phiếu KPH
  </Button>;

  return <StorePageLayout className="store-home-page">
    <StorePageHero>
      <div className="store-home-welcome">
        <span>Xin chào,</span>
        <h2>{profile.fullName}</h2>
        <p>Cửa hàng: {profile.storeCode} · {profile.storeName}</p>
      </div>
    </StorePageHero>
    <StorePageSurface className="store-home-surface store-shift-home">
      <section className="store-shift-work" aria-labelledby="store-shift-heading">
        <header className="store-shift-heading">
          <h2 id="store-shift-heading" tabIndex={-1} data-lot-source-heading>Việc trong ca</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="Thông báo" disabled={suspended} onClick={() => navigate("notifications")}>
            <Bell size={21} aria-hidden="true" />
          </Button>
        </header>
        {(canReviewKph || createKph) && <div className="store-shift-actions">
          {canReviewKph && <Button type="button" disabled={suspended} onClick={onOpenPendingKph}>
            <ClipboardList size={18} aria-hidden="true" />Phiếu chờ duyệt
          </Button>}
          {createKph}
        </div>}
        <section className="store-shift-expired" aria-labelledby="store-shift-expired-heading">
          <header className="store-shift-expired-heading">
            <h3 id="store-shift-expired-heading">Lô đã hết hạn</h3>
            {page && <span>{page.totalItems} lô</span>}
          </header>
          {access.isPending ? <p role="status">Đang kiểm tra quyền DATE…</p>
            : access.isError ? <div className="store-shift-feedback" role="alert">
              <p>Chưa tải được quyền DATE.</p><Button type="button" variant="ghost" disabled={suspended || access.isFetching} onClick={() => void access.refetch()}>Thử lại</Button>
            </div>
            : !canViewDate ? <p role="status">Tài khoản chưa có quyền xem lô DATE tại cửa hàng này.</p>
            : lots.isError ? <div className="store-shift-feedback" role="alert">
              <p>Chưa tải được lô hết hạn.</p><Button type="button" variant="ghost" disabled={suspended || lots.isFetching} onClick={() => void lots.refetch()}>Thử lại</Button>
            </div>
            : !page ? <p role="status">Đang tải lô hết hạn…</p>
            : !page.totalItems ? <p role="status">Không có lô đã hết hạn đang theo dõi.</p>
            : <>
              <ul className="store-shift-lots">
                {page.items.map(lot => <li key={lot.id}>
                  <button type="button" className="store-shift-lot" data-home-date-lot={lot.id}
                    aria-haspopup="dialog" disabled={suspended} onClick={event => onOpenDateLot(lot.id, event.currentTarget)}>
                    <span className="store-shift-lot-copy">
                      <strong>{lot.productName}</strong>
                      <span className="store-shift-lot-identity">
                        <b>{lot.lotCode ? `Lô ${lot.lotCode}` : "Chưa có mã lô"}</b>
                        <span>SKU {lot.skuCode}</span>
                      </span>
                    </span>
                    <span className="store-shift-lot-facts">
                      <span>HSD <time dateTime={lot.expiresOn}>{formatDisplayDate(lot.expiresOn as LocalDate)}</time></span>
                      <span>Còn theo dõi <strong>{lot.remainingQuantity.replace(".", ",")} {lot.unit}</strong></span>
                      <span className="store-shift-lot-overdue">Quá hạn {daysBetween(lot.expiresOn as LocalDate, page.businessDate as LocalDate)} ngày</span>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>)}
              </ul>
              <Button type="button" className="store-shift-all-lots" variant="ghost" disabled={suspended} onClick={onOpenExpiredLots}>
                Xem toàn bộ lô hết hạn <ChevronRight size={16} aria-hidden="true" />
              </Button>
            </>}
        </section>
      </section>
      <section className="store-shift-tools" id="store-home-features" aria-labelledby="store-shift-tools-heading">
        <h2 id="store-shift-tools-heading">Công cụ cửa hàng</h2>
        <ul>
          {tools.map(({ screen, title, icon: Icon }) => <li key={screen}>
            <Button type="button" variant="secondary" disabled={suspended} onClick={() => navigate(screen)}>
              <Icon size={20} aria-hidden="true" />
              <span>{screen === "reports" ? "Báo cáo kỳ" : screen === "kph" ? "Phiếu KPH" : title}</span>
            </Button>
          </li>)}
        </ul>
      </section>
    </StorePageSurface>
  </StorePageLayout>;
}

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import dateLotPage from "../../../contracts/fixtures/api/date-lot-page.json";
import type { DateApi, DateLot } from "./date-api";
import { OnlineApiError } from "./online-kph";
import { StoreOnlineHome } from "./store-online-home";

const storeId = dateLotPage.items[0]!.storeId;
const profile = {
  storeName: "An Phú mẫu", storeCode: "0001", fullName: "Người thử",
  employeeCode: "", role: "" as const,
};
const page = {
  ...dateLotPage, pageSize: 3, businessDate: "2026-11-29", totalItems: 4, totalPages: 2,
  items: [
    { ...dateLotPage.items[0]!, expiresOn: "2026-11-01" },
    { ...dateLotPage.items[0]!, id: "second-lot", lotCode: "000008", remainingQuantity: "1.25" },
  ] as DateLot[],
};
const empty = { ...page, items: [], totalItems: 0, totalPages: 0 };
const access = { id: storeId, name: profile.storeName, code: profile.storeCode };

function setup() {
  const api = {
    listStores: vi.fn<DateApi["listStores"]>().mockResolvedValue([{ ...access, capabilities: ["VIEW"] }]),
    list: vi.fn<DateApi["list"]>().mockResolvedValue(page),
    detail: vi.fn(), create: vi.fn(), update: vi.fn(), scheduleReminder: vi.fn(), process: vi.fn(), suggest: vi.fn(),
  };
  const client = new QueryClient();
  const props = {
    api, profile, userId: "employee-a", storeId, suspended: false, verifiedAt: 1,
    kphCapabilities: ["VIEW", "CREATE"], navigate: vi.fn(), onOpenDateLot: vi.fn(),
    onOpenExpiredLots: vi.fn(), onOpenPendingKph: vi.fn(), onSessionExpired: vi.fn(),
  } satisfies ComponentProps<typeof StoreOnlineHome>;
  function mount(overrides?: Partial<ComponentProps<typeof StoreOnlineHome>>) {
    return render(<QueryClientProvider client={client}><StoreOnlineHome {...props} {...overrides} /></QueryClientProvider>);
  }
  return { api, client, mount, props };
}

describe("Store online work at the start of a shift", () => {
  it("lists matching lots by ID with API date, exact quantity, and reviewer actions", async () => {
    const { api, mount, props } = setup();
    api.listStores.mockResolvedValue([{ ...access, capabilities: ["VIEW", "REPORT"] }]);
    mount({ kphCapabilities: ["VIEW", "CREATE", "REVIEW"] });

    const first = await screen.findByRole("button", { name: /Lô 000007/ });
    const second = screen.getByRole("button", { name: /Lô 000008/ });
    expect(first).toHaveTextContent("Quá hạn 28 ngày");
    expect(first).toHaveTextContent("HSD 01/11/2026");
    expect(first).toHaveTextContent("Còn theo dõi 0,37525 kg");
    expect(second).toHaveTextContent("Còn theo dõi 1,25 kg");
    expect(screen.getByText("4 lô")).toBeVisible();
    expect(api.list).toHaveBeenCalledWith(storeId, { phase: "EXPIRED", sort: "expiry", page: 1, pageSize: 3 }, expect.any(AbortSignal));
    const review = screen.getByRole("button", { name: "Phiếu chờ duyệt" });
    expect(review.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(second);
    expect(props.onOpenDateLot).toHaveBeenCalledWith("second-lot", second);
    fireEvent.click(review);
    fireEvent.click(screen.getByRole("button", { name: "Xem toàn bộ lô hết hạn" }));
    expect(props.onOpenPendingKph).toHaveBeenCalledOnce();
    expect(props.onOpenExpiredLots).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Báo cáo kỳ" })).toBeVisible();
  });

  it("does not request lot data while checking rights or from a different effective store", async () => {
    const { api, mount, props } = setup();
    let finish!: (stores: Awaited<ReturnType<DateApi["listStores"]>>) => void;
    api.listStores.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    mount({ kphCapabilities: ["VIEW", "CREATE", "EXPORT"] });

    expect(screen.getByText("Đang kiểm tra quyền DATE…")).toBeVisible();
    expect(api.list).not.toHaveBeenCalled();
    await act(async () => finish([{ ...access, id: "other-store", capabilities: ["VIEW", "REPORT"] }]));
    expect(await screen.findByText("Tài khoản chưa có quyền xem lô DATE tại cửa hàng này.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Phiếu chờ duyệt" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Báo cáo kỳ" })).not.toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Lập phiếu KPH" }));
    expect(props.navigate).toHaveBeenCalledWith("kph");
  });

  it("hides previous rows on a forbidden refresh and only shows empty after a successful retry", async () => {
    const { api, client, mount, props } = setup();
    mount();
    await screen.findByRole("button", { name: /Lô 000007/ });
    api.list.mockRejectedValueOnce(new OnlineApiError("Forbidden", 403));
    await act(async () => { await client.invalidateQueries({ queryKey: ["date-lots", props.userId, storeId] }); });

    expect(await screen.findByRole("alert")).toHaveTextContent("Chưa tải được lô hết hạn.");
    expect(screen.queryByRole("button", { name: /Lô 000007/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Không có lô đã hết hạn đang theo dõi.")).not.toBeInTheDocument();
    await waitFor(() => expect(props.onSessionExpired).toHaveBeenCalledOnce());

    api.list.mockResolvedValueOnce(empty);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Không có lô đã hết hạn đang theo dõi.")).toBeVisible();
  });
});

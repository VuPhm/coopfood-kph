import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StoreOnlineDate } from "./store-online-date";
import type { DateApi, DateLotDetail } from "./date-api";

const timestamp = "2026-11-01T00:00:00Z";
const actor = { id: "actor", displayName: "Nhân viên mẫu" };
const lot: DateLotDetail = {
  id: "sample-lot",
  storeId: "store",
  lookupStatus: "MANUAL",
  barcode: null,
  skuCode: "000045",
  productName: "Sữa chua ít đường",
  supplierCode: null,
  supplierName: null,
  lotCode: "LO-SHIFT01",
  manufacturedOn: null,
  expiresOn: "2026-11-01",
  trackedQuantity: "3",
  processedQuantity: "0.5",
  remainingQuantity: "2.5",
  unit: "kg",
  processingStatus: "OPEN",
  remindOn: null,
  reminderState: "NONE",
  version: 2,
  createdBy: actor,
  updatedBy: actor,
  createdAt: timestamp,
  updatedAt: timestamp,
  kphType: null,
  processingHistory: [],
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-28T18:00:00Z"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("opens a scoped overlay without fetching the DATE list and gives missing NSX its own explanation", async () => {
  const list = vi.fn<DateApi["list"]>();
  const listStores = vi.fn<DateApi["listStores"]>().mockResolvedValue([{ id: "store", code: "001", name: "Mẫu", capabilities: ["VIEW"] }]);
  const detail = vi.fn<DateApi["detail"]>().mockResolvedValue(lot);
  const api = { list, listStores, detail } as unknown as DateApi;
  const onClose = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}>
    <StoreOnlineDate api={api} userId="user" storeId="store" verifiedAt={0} csrf="fixture" lookupBarcode={vi.fn()}
      onSessionExpired={vi.fn()} lotOverlay={{ id: lot.id, onClose }} />
  </QueryClientProvider>);

  expect(await screen.findByText("Lô LO-SHIFT01")).toBeVisible();
  const dialog = within(screen.getByRole("dialog", { name: "Chi tiết lô DATE" }));
  const summary = within(dialog.getByLabelText("Hạn sử dụng và lượng còn theo dõi"));
  expect(dialog.getByText("SKU 000045")).toBeVisible();
  expect(summary.getByText("HSD")).toBeVisible();
  expect(summary.getByText("01/11/2026")).toBeVisible();
  expect(summary.getByText("Quá hạn 28 ngày")).toBeVisible();
  expect(summary.getByText("Còn theo dõi")).toBeVisible();
  expect(summary.getByText("2,5 kg")).toBeVisible();
  expect(dialog.getByText("Đã xử lý")).toBeVisible();
  expect(dialog.getByText("0,5 kg")).toBeVisible();
  expect(dialog.getByText(/Thiếu NSX để tính mốc cảnh báo/)).toBeVisible();
  expect(dialog.queryByText("Chưa đủ dữ liệu")).not.toBeInTheDocument();
  expect(detail).toHaveBeenCalledWith("store", lot.id, expect.anything());
  expect(list).not.toHaveBeenCalled();
  expect(screen.queryByRole("region", { name: "Danh sách lô DATE", hidden: true })).not.toBeInTheDocument();

  fireEvent.keyDown(dialog.getByRole("button", { name: "Đóng" }), { key: "Escape" });
  expect(onClose).toHaveBeenCalledOnce();
});

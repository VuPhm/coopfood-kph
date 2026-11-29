import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import summary from "../../../contracts/fixtures/api/date-report.json";
import type { DateApi } from "./date-api";
import type { ReportGateway } from "./store-report-api";
import type { StoreSessionGateway } from "./store-session-api";
import { StoreOnlineReports } from "./store-online-reports";
import { StorePageHeaderContext } from "./store-page-hero";

beforeEach(() => {
  window.history.replaceState(null, "", "#home");
  window.history.pushState(null, "", "#reports");
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

it("returns to the same filtered history page after opening a saved report", async () => {
  const storeId = summary.store.id;
  const listStores = vi.fn<DateApi["listStores"]>().mockResolvedValue([
    { ...summary.store, capabilities: ["REPORT"] },
  ]);
  const history = vi.fn<ReportGateway["history"]>().mockImplementation(async (_storeId, _search, page) => ({
    items: page === 2 ? [summary] : [], page, pageSize: 25, totalItems: 26, totalPages: 2,
  }));
  const rows = vi.fn<ReportGateway["rows"]>().mockResolvedValue({
    items: [], page: 1, pageSize: 25, totalItems: 0, totalPages: 0,
  });
  const gateway = { date: { listStores }, reports: { history, rows } } as unknown as StoreSessionGateway;
  const client = new QueryClient();
  const workspace = (userId: string) => <QueryClientProvider client={client}>
    <StorePageHeaderContext.Provider value={options => <>
      <h1>{options?.title}</h1>
      {options?.onBack && <button onClick={options.onBack}>{options.backLabel}</button>}
    </>}>
      <StoreOnlineReports userId={userId} storeId={storeId} gateway={gateway} csrf="csrf-sample"
        suspended={false} verifiedAt={1} refreshScope={vi.fn()} />
    </StorePageHeaderContext.Provider>
  </QueryClientProvider>;
  const app = render(workspace("manager-sample"));

  const search = "DATE tháng 11";
  fireEvent.click(await screen.findByRole("button", { name: "Lịch sử" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Tìm báo cáo" }), { target: { value: search } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Trang sau" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));

  const openReport = () => screen.findByRole("button", { name: /DATE hiện tại/ });
  fireEvent.click(await openReport());
  expect(screen.getByRole("heading", { name: summary.title })).toBeVisible();
  const historyState = JSON.stringify(window.history.state);
  for (const privateValue of [search, summary.title, summary.id, summary.createdBy.displayName]) {
    expect(historyState).not.toContain(privateValue);
  }

  window.history.back();
  expect(await screen.findByRole("textbox", { name: "Tìm báo cáo" })).toHaveValue(search);
  expect(await screen.findByText("Trang 2 / 2")).toBeVisible();
  expect(window.location.hash).toBe("#reports");

  fireEvent.click(await openReport());
  fireEvent.click(screen.getByRole("button", { name: "Về lịch sử" }));
  expect(await screen.findByRole("textbox", { name: "Tìm báo cáo" })).toHaveValue(search);
  expect(await screen.findByText("Trang 2 / 2")).toBeVisible();

  fireEvent.click(await openReport());
  app.rerender(workspace("manager-other"));
  expect(await screen.findByRole("heading", { name: "Chọn báo cáo" })).toBeVisible();
  expect(screen.queryByText(summary.title)).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: "Tìm báo cáo" })).not.toBeInTheDocument();
});

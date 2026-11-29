import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StoreOnlineApp } from "./store-online-app";
import { OnlineApiError } from "./online-kph";
import type { StoreSessionGateway } from "./store-session-api";
import type { DateLot, DateLotDetail } from "./date-api";

const employee = { id: "store-a", code: "0001", name: "Cửa hàng A", capabilities: ["VIEW", "CREATE"] as ("VIEW" | "CREATE" | "REVIEW" | "EXPORT")[] };
const manager = { ...employee, id: "store-b", code: "0002", name: "Cửa hàng B", capabilities: ["VIEW", "CREATE", "REVIEW", "EXPORT"] as ("VIEW" | "CREATE" | "REVIEW" | "EXPORT")[] };
const session = { user: { id: "user", username: "test", displayName: "Người kiểm thử", globalRoles: [], stores: [] }, csrfToken: "synthetic" };
const emptyDatePage = { items: [], page: 1, pageSize: 25, totalItems: 0, totalPages: 0, attentionCount: 0, businessDate: "2026-11-23" };
function gateway(): StoreSessionGateway {
  return { reports: { source: vi.fn(), create: vi.fn(), history: vi.fn(), rows: vi.fn() }, date: { listStores: vi.fn().mockResolvedValue([employee, manager]), list: vi.fn().mockResolvedValue(emptyDatePage),
    detail: vi.fn(), create: vi.fn(), update: vi.fn(), scheduleReminder: vi.fn(), process: vi.fn(), suggest: vi.fn().mockResolvedValue([]) }, reviewRecord: vi.fn(), prepareExport: vi.fn(), createRecord: vi.fn(), lookupBarcode: vi.fn(), loadHistory: vi.fn(), getSession: vi.fn().mockResolvedValue(session), listStoreAccess: vi.fn().mockResolvedValue([employee, manager]), login: vi.fn().mockResolvedValue(session), logout: vi.fn().mockResolvedValue(undefined), changePassword: vi.fn().mockResolvedValue(undefined) };
}
async function selectA() { fireEvent.click(await screen.findByRole("button", { name: "0001 · Cửa hàng A" })); await screen.findByRole("heading", { name: "Việc trong ca" }); }
beforeEach(() => { window.history.replaceState(null, "", "#home"); });
describe("Store online session", () => {
  it("keeps the same login draft through a pending background check and network failure", async () => {
    const api = gateway();
    vi.mocked(api.getSession).mockRejectedValue(new OnlineApiError("expired", 401));
    render(<StoreOnlineApp gateway={api} />);
    const username = await screen.findByLabelText("Tên đăng nhập");
    const password = screen.getByLabelText("Mật khẩu");
    fireEvent.change(username, { target: { value: "draft-user" } });
    fireEvent.change(password, { target: { value: " synthetic draft " } });
    let reject!: (error: Error) => void;
    vi.mocked(api.getSession).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    const before = vi.mocked(api.getSession).mock.calls.length;
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(api.getSession).toHaveBeenCalledTimes(before + 1));
    expect(screen.getByLabelText("Mật khẩu")).toBe(password);
    await act(async () => reject(new Error("offline")));
    expect(screen.getByLabelText("Tên đăng nhập")).toBe(username);
    expect(password).toHaveValue(" synthetic draft ");
    expect(username).toHaveValue("draft-user");
  });


  it("switches to an inherited store with export capability and no review capability", async () => {
    const api = gateway();
    const assigned = { id: employee.id, code: employee.code, name: employee.name, role: "EMPLOYEE" as const };
    vi.mocked(api.getSession).mockResolvedValue({ ...session, user: { ...session.user, stores: [assigned] } });
    vi.mocked(api.listStoreAccess).mockResolvedValue([employee, { ...manager, capabilities: ["VIEW", "CREATE", "EXPORT"] }]);
    render(<StoreOnlineApp gateway={api} />); await selectA();
    fireEvent.click(screen.getByRole("button", { name: "Tài khoản" }));
    expect(screen.getByText("Xem phiếu")).toBeInTheDocument(); expect(screen.queryByText("Duyệt phiếu")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Đổi cửa hàng" }));
    fireEvent.click(await screen.findByRole("button", { name: "0002 · Cửa hàng B" }));
    await screen.findByRole("heading", { name: "Việc trong ca" }); fireEvent.click(screen.getByRole("button", { name: "Tài khoản" }));
    expect(await screen.findByText("Xuất phiếu")).toBeVisible();
    expect(screen.queryByText("Duyệt phiếu")).not.toBeInTheDocument();
    expect(screen.queryByText("Mã cửa hàng · 0001")).not.toBeInTheDocument();
  });
  it("removes revoked store at the next refresh and does not select another store automatically", async () => {
    const api = gateway(); render(<StoreOnlineApp gateway={api} />); await selectA();
    vi.mocked(api.listStoreAccess).mockResolvedValue([manager]);
    fireEvent(window, new Event("hashchange"));
    await screen.findByRole("heading", { name: "Chọn cửa hàng" });
    expect(screen.queryByText("Mã cửa hàng · 0001")).not.toBeInTheDocument(); expect(screen.queryByText("Duyệt phiếu")).not.toBeInTheDocument();
  });
  it("hides all previous scope on network failure, retries, and clears selection", async () => {
    const api = gateway(); render(<StoreOnlineApp gateway={api} />); await selectA();
    vi.mocked(api.listStoreAccess).mockRejectedValue(new TypeError("offline")); fireEvent(window, new Event("hashchange"));
    await screen.findByRole("alert"); expect(screen.queryByText("Mã cửa hàng · 0001")).not.toBeInTheDocument();
    vi.mocked(api.listStoreAccess).mockResolvedValue([employee]); fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await screen.findByRole("heading", { name: "Chọn cửa hàng" });
  });
  it("requires login after expiry and sends entered credentials without trimming password", async () => {
    const api = gateway(); vi.mocked(api.getSession).mockRejectedValue(new OnlineApiError("expired", 401));
    render(<StoreOnlineApp gateway={api} />);
    fireEvent.change(await screen.findByLabelText("Tên đăng nhập"), { target: { value: "test" } });
    fireEvent.change(screen.getByLabelText("Mật khẩu"), { target: { value: " password with spaces " } });
    vi.mocked(api.getSession).mockResolvedValue(session);
    fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
    await screen.findByRole("heading", { name: "Chọn cửa hàng" });
    expect(api.login).toHaveBeenCalledWith("test", " password with spaces ");
    expect(screen.queryByText("Vào bản dùng thử")).not.toBeInTheDocument();
  });
  it("updates a manager downgrade in place and hides old capabilities while revalidating", async () => {
    const api = gateway();
    vi.mocked(api.listStoreAccess).mockResolvedValue([{ ...employee, capabilities: manager.capabilities }]);
    render(<StoreOnlineApp gateway={api} />); await selectA();
    fireEvent.click(screen.getByRole("button", { name: "Tài khoản" }));
    expect(screen.getByText("Duyệt phiếu")).toBeInTheDocument();
    let resolve!: (value: Awaited<ReturnType<StoreSessionGateway["listStoreAccess"]>>) => void;
    const pending = new Promise<Awaited<ReturnType<StoreSessionGateway["listStoreAccess"]>>>(done => { resolve = done; });
    vi.mocked(api.listStoreAccess).mockReturnValueOnce(pending);
    fireEvent(window, new Event("focus"));
    await screen.findByText("Đang xác minh phiên và quyền cửa hàng…");
    expect(screen.getByRole("navigation", { name: "Điều hướng chính trên mobile", hidden: true })).toBeVisible();
    expect(screen.queryByText("Duyệt phiếu")).not.toBeInTheDocument();
    resolve([employee]);
    expect(await screen.findByRole("heading", { name: "Người kiểm thử" })).toBeInTheDocument();
    expect(screen.getByText("Xem phiếu")).toBeVisible();
    expect(screen.queryByText("Duyệt phiếu")).not.toBeInTheDocument();
  });
  it("opens the scoped KPH workspace with pending approval from the manager Home", async () => {
    const api = gateway();
    vi.mocked(api.loadHistory).mockResolvedValue({ records: [], page: 1, pageSize: 25, totalItems: 0, totalPages: 0, typeTotals: { TPCN: 0, TPTS: 0 } });
    render(<StoreOnlineApp gateway={api} />);
    await selectA();
    expect(screen.queryByRole("button", { name: "Phiếu chờ duyệt" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tài khoản" }));
    fireEvent.click(screen.getByRole("button", { name: "Đổi cửa hàng" }));
    fireEvent.click(await screen.findByRole("button", { name: "0002 · Cửa hàng B" }));
    fireEvent.click(await screen.findByRole("button", { name: "Phiếu chờ duyệt" }));
    await waitFor(() => expect(api.loadHistory).toHaveBeenCalledWith(manager.id,
      expect.objectContaining({ approvalStatus: "PENDING", type: "TPTS" }), expect.anything()));
  });
  it("checks DATE report capability before showing the report library", async () => {
    render(<StoreOnlineApp gateway={gateway()} />); await selectA();
    window.history.replaceState(null, "", "#reports"); fireEvent(window, new Event("hashchange"));
    await screen.findByText("Tài khoản chưa có quyền báo cáo tại cửa hàng này.");
    expect(screen.queryByText("Vào bản dùng thử")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tạo lô" })).not.toBeInTheDocument();
    window.history.replaceState(null, "", "#home");
  });
  it("opens the compact DATE workspace with scoped server list and catalog lookup", async () => {
    const api = gateway();
    render(<StoreOnlineApp gateway={api} />); await selectA();
    fireEvent.click(await screen.findByRole("button", { name: "Quản lý DATE" }));
    await screen.findByRole("heading", { name: "Lô DATE" });
    expect(await screen.findByRole("region", { name: "Danh sách lô DATE" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Thêm theo dõi DATE" })).toBeEnabled();
    expect(api.date.list).toHaveBeenCalledWith(employee.id, { q: "", page: 1 }, expect.anything());
    expect(screen.getByRole("button", { name: "Quét / tra mã hàng" })).toHaveAttribute("aria-expanded", "false");
    expect(document.querySelectorAll("[data-date-lot-id]")).toHaveLength(0);
    expect(screen.queryByText("Cải thìa VietGAP 500 g")).not.toBeInTheDocument();
    expect(api.lookupBarcode).not.toHaveBeenCalled();
    expect(api.createRecord).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "#home");
  });
  it("loads grouped DATE notices from the scoped paged API and opens the exact lot detail", async () => {
    const api = gateway();
    const dueLot = { id: "lot-outside-page", storeId: employee.id, lookupStatus: "MANUAL", barcode: null,
      skuCode: "000045", productName: "Cải thìa", supplierCode: null, supplierName: null, lotCode: "LOT-REAL-7",
      manufacturedOn: "2026-11-01", expiresOn: "2026-12-15", trackedQuantity: "2", processedQuantity: "0",
      remainingQuantity: "2", unit: "EA", processingStatus: "OPEN", version: 2, remindOn: "2026-11-23",
      reminderState: "DUE" };
    const firstLot = { ...dueLot, id: "page-one-lot", productName: "Cà rốt", lotCode: "LOT-FIRST" };
    vi.mocked(api.date.list).mockImplementation(async (_storeId, query) => query.page === 2
      ? { ...emptyDatePage, items: [dueLot], page: 2, totalItems: 26, totalPages: 2 } as Awaited<ReturnType<typeof api.date.list>>
      : { ...emptyDatePage, items: [firstLot], totalItems: 26, totalPages: 2 } as Awaited<ReturnType<typeof api.date.list>>);
    vi.mocked(api.date.detail).mockResolvedValue({ ...dueLot, createdBy: { id: "user", displayName: "Người kiểm thử" },
      updatedBy: { id: "user", displayName: "Người kiểm thử" }, createdAt: "2026-11-01T00:00:00Z",
      updatedAt: "2026-11-23T00:00:00Z", kphType: null, processingHistory: [] } as Awaited<ReturnType<typeof api.date.detail>>);
    render(<StoreOnlineApp gateway={api} />); await selectA();
    fireEvent.click(screen.getByRole("button", { name: "Thông báo" }));
    expect(await screen.findByRole("heading", { name: "DATE" })).toBeVisible();
    expect(api.date.list).toHaveBeenCalledWith(employee.id,
      { attentionOnly: true, sort: "notification", page: 1, pageSize: 25 }, expect.anything());
    expect(screen.queryByText(/Lô LOT-REAL-7/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tải thêm" }));
    expect(await screen.findByText(/Lô LOT-REAL-7/)).toBeVisible();
    expect(api.date.list).toHaveBeenCalledWith(employee.id,
      { attentionOnly: true, sort: "notification", page: 2, pageSize: 25 }, expect.anything());
    const notice = screen.getByRole("button", { name: /Cải thìa/ });
    fireEvent.click(notice);
    await waitFor(() => expect(api.date.detail).toHaveBeenCalledWith(employee.id, dueLot.id, expect.anything()));
    expect(await screen.findByRole("heading", { name: "Chi tiết lô DATE" })).toBeVisible();
    expect(location.hash).toBe("#notifications");
    expect(vi.mocked(api.date.list).mock.calls.every(([, filters]) => "attentionOnly" in filters || filters.phase === "EXPIRED")).toBe(true);
    fireEvent.keyDown(await screen.findByRole("dialog", { name: "Chi tiết lô DATE" }), { key: "Escape" });
    await waitFor(() => expect(notice).toHaveFocus());
    expect(location.hash).toBe("#notifications");
  });
  it("returns focus to the notifications heading when a reminder removes the source row", async () => {
    const api = gateway();
    const lot: DateLot = {
      id: "lot-to-schedule", storeId: manager.id, lookupStatus: "MANUAL", barcode: null,
      skuCode: "000045", productName: "Sữa chua", supplierCode: null, supplierName: null,
      lotCode: "LOT-SCHEDULE", manufacturedOn: null, expiresOn: "2026-11-01",
      trackedQuantity: "2.5", processedQuantity: "0", remainingQuantity: "2.5", unit: "kg",
      processingStatus: "OPEN", version: 2, remindOn: null, reminderState: "NONE",
      createdBy: { id: "user", displayName: "Mẫu" }, updatedBy: { id: "user", displayName: "Mẫu" },
      createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-23T00:00:00Z",
    };
    const detail: DateLotDetail = { ...lot, kphType: null, processingHistory: [] };
    let scheduled = false;
    vi.mocked(api.date.listStores).mockResolvedValue([{ ...manager, capabilities: ["VIEW", "REMIND"] }]);
    vi.mocked(api.date.list).mockImplementation(async () => scheduled ? emptyDatePage :
      { ...emptyDatePage, items: [lot], totalItems: 1, totalPages: 1 });
    vi.mocked(api.date.detail).mockResolvedValue(detail);
    vi.mocked(api.date.scheduleReminder).mockImplementation(async () => {
      scheduled = true;
      return { ...detail, remindOn: "2026-11-24", reminderState: "SCHEDULED", version: 3 };
    });
    render(<StoreOnlineApp gateway={api} />);
    fireEvent.click(await screen.findByRole("button", { name: "0002 · Cửa hàng B" }));
    fireEvent.click(await screen.findByRole("button", { name: "Thông báo" }));
    const notices = within(await screen.findByRole("region", { name: "Danh sách thông báo" }));
    fireEvent.click(await notices.findByRole("button", { name: /LOT-SCHEDULE/ }));
    await screen.findByText("Lô LOT-SCHEDULE");
    const dialog = within(screen.getByRole("dialog", { name: "Chi tiết lô DATE" }));
    fireEvent.click(dialog.getByRole("button", { name: "Hẹn nhắc" }));
    fireEvent.click(dialog.getByRole("button", { name: "Xác nhận hẹn" }));
    await dialog.findByText(/Đã hẹn|Đã đặt|Báo lại 24/);
    fireEvent.click(dialog.getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(document.querySelector("[data-lot-source-heading]")).toHaveFocus());
    expect(screen.queryByRole("button", { name: /LOT-SCHEDULE/ })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Chưa có thông báo" })).toBeVisible();
  });
  it("sends the measured quantity and explicit unit, masks the draft on refresh and clears old store data", async () => {
    const api = gateway(); render(<StoreOnlineApp gateway={api} />); await selectA();
    fireEvent.click(await screen.findByRole("button", { name: "Quản lý DATE" }));
    const createDate = await screen.findByRole("button", { name: "Thêm theo dõi DATE" });
    await waitFor(() => expect(createDate).toBeEnabled());
    fireEvent.click(createDate);
    await screen.findByRole("heading", { name: "Thêm theo dõi DATE" });
    vi.mocked(api.lookupBarcode).mockResolvedValue({ status: "NOT_FOUND", barcode: "000123" });
    fireEvent.change(screen.getByLabelText(/Barcode \(nếu có\)/), { target: { value: "000123" } });
    fireEvent.click(screen.getByRole("button", { name: "Tra barcode" }));
    await screen.findByText(/Không tìm thấy barcode/);
    vi.mocked(api.date.suggest).mockResolvedValue([{ skuCode: "000045", productName: "Lô kiểm thử cửa hàng A" }]);
    fireEvent.change(document.querySelector<HTMLInputElement>("#date-online-sku")!, { target: { value: "000045" } });
    fireEvent.click(await screen.findByRole("button", { name: "000045 · Lô kiểm thử cửa hàng A" }));
    fireEvent.change(await screen.findByLabelText(/Số lô/), { target: { value: "LOT-A-ONLY" } });
    fireEvent.change(await screen.findByLabelText(/Số lượng đang theo dõi/), { target: { value: "0.125" } });
    fireEvent.change(await screen.findByLabelText(/Đơn vị/), { target: { value: "kg" } });
    fireEvent.change(await screen.findByLabelText(/HSD/), { target: { value: "30/11/2026" } });
    let release!: (stores: typeof employee[]) => void;
    vi.mocked(api.listStoreAccess).mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
    fireEvent(window, new Event("focus"));
    await screen.findByText("Đang xác minh phiên và quyền cửa hàng…");
    expect(screen.queryByDisplayValue("Lô kiểm thử cửa hàng A")).not.toBeInTheDocument();
    release([employee, manager]);
    expect(await screen.findByDisplayValue("Lô kiểm thử cửa hàng A")).toBeVisible();
    const saved = { id: "real-lot-id", storeId: employee.id, skuCode: "000045", productName: "Lô kiểm thử cửa hàng A",
      lotCode: "LOT-A-ONLY", trackedQuantity: "0.125", remainingQuantity: "0.125", processedQuantity: "0", unit: "kg",
      manufacturedOn: null, expiresOn: "2026-11-30", processingStatus: "OPEN", lookupStatus: "MANUAL", version: 1 };
    vi.mocked(api.date.create).mockRejectedValueOnce(new OnlineApiError("temporary", 503))
      .mockResolvedValueOnce({ lot: saved, duplicateWarning: false } as Awaited<ReturnType<typeof api.date.create>>);
    vi.mocked(api.date.list).mockImplementation(async id => id === employee.id
      ? { ...emptyDatePage, items: [saved], totalItems: 1, totalPages: 1 } as Awaited<ReturnType<typeof api.date.list>>
      : emptyDatePage);
    fireEvent.click(screen.getByRole("button", { name: "Lưu lô" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Lưu lô" }));
    await waitFor(() => expect(api.date.create).toHaveBeenCalledWith(employee.id,
      expect.objectContaining({ skuCode: "000045", productName: saved.productName, lotCode: "LOT-A-ONLY", trackedQuantity: "0.125", unit: "kg", manufacturedOn: null, lookupStatus: "NOT_FOUND", barcode: "000123" }),
      expect.any(String), expect.any(String)));
    expect(vi.mocked(api.date.create).mock.calls[0]?.[2]).toBe(vi.mocked(api.date.create).mock.calls[1]?.[2]);
    expect(await screen.findByRole("button", { name: /Lô kiểm thử cửa hàng A/ })).toBeVisible();
    expect(document.querySelectorAll('[data-date-lot-id="real-lot-id"]')).toHaveLength(1);
    expect(api.createRecord).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Tài khoản" }));
    fireEvent.click(screen.getByRole("button", { name: "Đổi cửa hàng" }));
    fireEvent.click(await screen.findByRole("button", { name: "0002 · Cửa hàng B" }));
    await screen.findByRole("heading", { name: "Lô DATE" });
    expect(document.querySelectorAll("[data-date-lot-id]")).toHaveLength(0);
    expect(screen.queryByText("Lô kiểm thử cửa hàng A")).not.toBeInTheDocument();
    window.history.replaceState(null, "", "#home");
  });
  it("handles no effective stores and logs out through the gateway", async () => {
    const api = gateway(); vi.mocked(api.listStoreAccess).mockResolvedValue([]); render(<StoreOnlineApp gateway={api} />);
    await screen.findByText("Tài khoản chưa có quyền truy cập cửa hàng đang hoạt động.");
    vi.mocked(api.getSession).mockRejectedValue(new OnlineApiError("expired", 401));
    fireEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    await screen.findByLabelText("Tên đăng nhập"); await waitFor(() => expect(api.logout).toHaveBeenCalledOnce());
  });
  it("retains manual input through a masked scope refresh and closes it on revoke", async () => {
    const api = gateway();
    vi.mocked(api.lookupBarcode).mockResolvedValue({ status: "NOT_FOUND", barcode: "000123" });
    render(<StoreOnlineApp gateway={api} />); await selectA();
    fireEvent.click(await screen.findByRole("button", { name: "Quản lý DATE" }));
    const openLookup = await screen.findByRole("button", { name: "Quét / tra mã hàng" });
    await waitFor(() => expect(openLookup).toBeEnabled());
    fireEvent.click(openLookup);
    fireEvent.change(await screen.findByLabelText("Barcode"), { target: { value: "000123" } });
    fireEvent.click(screen.getByRole("button", { name: "Tra cứu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Nhập tay" }));
    const input = screen.getByLabelText("Tên sản phẩm");
    fireEvent.change(input, { target: { value: "Bản nháp chưa lưu" } });
    let release!: (value: typeof employee[]) => void;
    vi.mocked(api.listStoreAccess).mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
    fireEvent(window, new Event("focus"));
    await screen.findByText("Đang xác minh phiên và quyền cửa hàng…");
    expect(input.closest("[inert]")).toHaveAttribute("aria-hidden", "true");
    release([employee]);
    await waitFor(() => expect(input).toBeVisible());
    expect(input).toHaveValue("Bản nháp chưa lưu");
    vi.mocked(api.listStoreAccess).mockResolvedValue([]);
    fireEvent(window, new Event("hashchange"));
    await screen.findByRole("heading", { name: "Chọn cửa hàng" });
    expect(input).not.toBeInTheDocument();
    window.history.replaceState(null, "", "#home");
  });

  it("requires explicit selection when the session actor changes in the same store", async () => {
    const api = gateway(); render(<StoreOnlineApp gateway={api} />); await selectA();
    vi.mocked(api.getSession).mockResolvedValue({ ...session, user: { ...session.user, id: "other-user", displayName: "Người khác" } });
    fireEvent(window, new Event("hashchange"));
    await screen.findByRole("heading", { name: "Chọn cửa hàng" });
    expect(screen.queryByRole("heading", { name: "Quyền hàng không phù hợp" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "0001 · Cửa hàng A" }));
    await screen.findByRole("heading", { name: "Việc trong ca" });
    expect(screen.getByRole("heading", { name: "Người khác" })).toBeInTheDocument();
  });

});

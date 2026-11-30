import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import kphPage from "../../../contracts/fixtures/api/kph-page.json";
import schedulesFixture from "../../../contracts/fixtures/api/lifecycle-schedules.json";
import targetsFixture from "../../../contracts/fixtures/api/lifecycle-targets.json";
import catalogImportsFixture from "../../../contracts/fixtures/api/catalog-imports.json";
import catalogDetailFixture from "../../../contracts/fixtures/api/catalog-import-detail.json";
import catalogUploadFixture from "../../../contracts/fixtures/api/catalog-import-upload.json";
import sessionFixture from "../../../contracts/fixtures/api/session.json";
import adminUsersFixture from "../../../contracts/fixtures/api/admin-users.json";
import { App } from "./app";
import { AdminApiError, type CatalogImportBatch, type LifecycleAdminGateway } from "./lifecycle-admin";

const session = {
  ...sessionFixture,
  user: { ...sessionFixture.user, globalRoles: ["CHAIN_ADMIN" as const] },
};
const catalogSession = {
  ...sessionFixture,
  user: { ...sessionFixture.user, globalRoles: ["CATALOG_ADMIN" as const] },
};
const targets = targetsFixture as Awaited<ReturnType<LifecycleAdminGateway["listTargets"]>>;
const futureDate = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
const schedules = schedulesFixture.map((schedule) => ({ ...schedule, effectiveDate: futureDate })) as Awaited<ReturnType<LifecycleAdminGateway["listSchedules"]>>;
const adminUsers = adminUsersFixture as Awaited<ReturnType<LifecycleAdminGateway["listUsers"]>>;

function gateway(overrides: Partial<LifecycleAdminGateway> = {}): LifecycleAdminGateway {
  return {
    getSession: vi.fn().mockResolvedValue(session),
    login: vi.fn().mockResolvedValue(session),
    logout: vi.fn().mockResolvedValue(undefined),
    changePassword: vi.fn().mockResolvedValue(undefined),
    listChainKphRecords: vi.fn().mockResolvedValue(kphPage),
    listTargets: vi.fn().mockResolvedValue(targets),
    listSchedules: vi.fn().mockResolvedValue(schedules),
    createSchedule: vi.fn().mockResolvedValue(schedules[0]),
    reschedule: vi.fn().mockResolvedValue(schedules[0]),
    cancel: vi.fn().mockResolvedValue({ ...schedules[0], status: "CANCELLED" }),
    execute: vi.fn().mockResolvedValue({ ...schedules[0], status: "EXECUTED" }),
    listCatalogImports: vi.fn().mockResolvedValue([]),
    getCatalogImport: vi.fn().mockRejectedValue(new Error("Không có batch catalog")),
    uploadCatalogImport: vi.fn().mockRejectedValue(new Error("Chưa cấu hình catalog")),
    getCatalogPublishPreview: vi.fn().mockRejectedValue(new Error("Không có bản xem trước")),
    publishCatalogImport: vi.fn(),
    listMembershipStores: vi.fn().mockResolvedValue([]),
    listAdminStores: vi.fn().mockResolvedValue([]),
    listAdminRegions: vi.fn().mockResolvedValue([]),
    createAdminStore: vi.fn(), updateAdminStore: vi.fn(), activateAdminStore: vi.fn(),
    createAdminUser: vi.fn(), updateAdminUser: vi.fn(), reactivateAdminUser: vi.fn(), resetAdminUserPassword: vi.fn(),
    setAdminGlobalRole: vi.fn(), listAdminRegionAssignments: vi.fn().mockResolvedValue([]), setAdminRegionAssignment: vi.fn(),
    listStoreMemberships: vi.fn().mockResolvedValue([]),
    lookupMembershipUser: vi.fn().mockRejectedValue(new Error("Không tìm thấy")),
    upsertMembership: vi.fn().mockRejectedValue(new Error("Chưa cấu hình")),
    revokeMembership: vi.fn().mockRejectedValue(new Error("Chưa cấu hình")),
    listUsers: vi.fn().mockResolvedValue(adminUsers),
    deactivateUser: vi.fn().mockImplementation(async (id: string) => ({ ...adminUsers.find((user) => user.id === id)!, active: false })),
    ...overrides,
  };
}

function renderApp(api: LifecycleAdminGateway, workspace = "lifecycle") {
  window.history.replaceState(null, "", `#${workspace}`);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><App gateway={api} /></QueryClientProvider>);
}

describe("Admin lifecycle workspace", () => {
  it("keeps an anonymous login draft during focus rechecks, including network failure", async () => {
    const unauthorized = Object.assign(new Error("Hết phiên"), { status: 401 });
    const api = gateway({ getSession: vi.fn().mockRejectedValue(unauthorized) });
    renderApp(api);
    const password = await screen.findByLabelText(/Mật khẩu/);
    const username = screen.getByLabelText(/Tên đăng nhập/);
    fireEvent.change(username, { target: { value: "typing-user" } });
    fireEvent.change(password, { target: { value: "typing-password" } });
    let reject!: (error: Error) => void;
    vi.mocked(api.getSession).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    const calls = vi.mocked(api.getSession).mock.calls.length;
    act(() => { focusManager.setFocused(false); focusManager.setFocused(true); });
    await waitFor(() => expect(api.getSession).toHaveBeenCalledTimes(calls + 1));
    expect(screen.getByLabelText(/Mật khẩu/)).toBe(password);
    await act(async () => reject(new Error("Network unavailable")));
    expect(screen.getByLabelText(/Mật khẩu/)).toBe(password);
    expect(password).toHaveValue("typing-password");
    expect(username).toHaveValue("typing-user");
    focusManager.setFocused(undefined);
  });

  it("shows a retry screen when the initial session check fails", async () => {
    renderApp(gateway({ getSession: vi.fn().mockRejectedValue(new Error("Network unavailable")) }));
    expect(await screen.findByRole("heading", { name: "Chưa thể mở Admin Web" })).toBeVisible();
  });
  it("logs out and removes the previous account's data before another login", async () => {
    const api = gateway();
    renderApp(api);
    await screen.findByText("CF-0012 · Nguyễn Kiệm");
    fireEvent.keyDown(screen.getByRole("button", { name: "Menu tài khoản" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Đăng xuất" }));
    await screen.findByRole("heading", { name: "Đăng nhập quản trị" });
    expect(screen.queryByText("CF-0012 · Nguyễn Kiệm")).not.toBeInTheDocument();
    vi.mocked(api.listTargets).mockResolvedValue([]);
    vi.mocked(api.listSchedules).mockResolvedValue([]);
    fireEvent.change(screen.getByLabelText(/Tên đăng nhập/), { target: { value: "another.admin" } });
    fireEvent.change(screen.getByLabelText(/Mật khẩu/), { target: { value: "synthetic-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
    await screen.findByRole("heading", { name: "Tổng quan vận hành" });
    fireEvent.click(await screen.findByRole("button", { name: "Lifecycle" }));
    await screen.findByText("Chưa có lịch ngừng hoạt động");
    expect(screen.queryByText("CF-0012 · Nguyễn Kiệm")).not.toBeInTheDocument();
  });

  it("returns to login when a lifecycle request reports an expired session", async () => {
    const api = gateway();
    renderApp(api);
    await screen.findByText("CF-0012 · Nguyễn Kiệm");
    vi.mocked(api.listSchedules).mockRejectedValue(Object.assign(new Error("Hết phiên"), { status: 401 }));
    fireEvent.click(screen.getByRole("button", { name: "Tải lại lịch ngừng hoạt động" }));
    await screen.findByRole("heading", { name: "Đăng nhập quản trị" });
    expect(screen.queryByText("CF-0012 · Nguyễn Kiệm")).not.toBeInTheDocument();
  });

  it.each(["lifecycle", "identity", "catalog"] as const)("changes password from %s and requires a fresh login", async (workspace) => {
    const api = gateway(workspace === "catalog" ? { getSession: vi.fn().mockResolvedValue(catalogSession) } : {});
    renderApp(api, workspace);
    if (workspace === "catalog") await screen.findByRole("heading", { name: "Kiểm tra catalog CSV" });
    else if (workspace === "identity") await screen.findByRole("heading", { name: "Tài khoản người dùng" });
    else await screen.findByText("CF-0012 · Nguyễn Kiệm");

    fireEvent.keyDown(screen.getByRole("button", { name: "Menu tài khoản" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Đổi mật khẩu" }));
    const dialog = screen.getByRole("dialog", { name: "Đổi mật khẩu" });
    fireEvent.change(within(dialog).getByLabelText(/Mật khẩu hiện tại/), { target: { value: "correct-password" } });
    fireEvent.change(within(dialog).getByLabelText(/Mật khẩu mới/), { target: { value: "Một mật khẩu rất riêng 2026!" } });
    fireEvent.change(within(dialog).getByLabelText(/Nhập lại mật khẩu mới/), { target: { value: "Một mật khẩu rất riêng 2026!" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Đổi mật khẩu" }));

    await waitFor(() => expect(api.changePassword).toHaveBeenCalledWith(
      "correct-password",
      "Một mật khẩu rất riêng 2026!",
    ));
    expect(await screen.findByText("Đã đổi mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Đăng nhập quản trị" })).toBeVisible();
  });

  it("resets a dismissed action draft and allows clearing an invalid date", async () => {
    const api = gateway();
    renderApp(api);
    await screen.findByText("CF-0012 · Nguyễn Kiệm");
    fireEvent.click(screen.getByRole("button", { name: "Đổi lịch" }));
    let dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: "Nháp không lưu" } });
    fireEvent.change(within(dialog).getByLabelText(/Ngày hiệu lực mới/), { target: { value: "" } });
    expect(within(dialog).getByLabelText(/Ngày hiệu lực mới/)).toHaveValue("");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu ngày mới" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("dd/mm/yyyy");
    expect(api.reschedule).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Quay lại" }));
    fireEvent.click(screen.getByRole("button", { name: "Hủy lịch" }));
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText(/Lý do/)).toHaveValue("");
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("recovers an expired session through the accessible login form", async () => {
    const expired = Object.assign(new Error("Phiên đăng nhập đã hết hạn."), { status: 401 });
    const api = gateway({ getSession: vi.fn().mockRejectedValue(expired) });
    renderApp(api);

    expect(await screen.findByRole("heading", { name: "Đăng nhập quản trị" })).toBeVisible();
    fireEvent.change(screen.getByRole("textbox", { name: /Tên đăng nhập/ }), { target: { value: "chain.admin" } });
    fireEvent.change(screen.getByLabelText(/Mật khẩu/), { target: { value: "correct-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));

    await waitFor(() => expect(api.login).toHaveBeenCalledWith("chain.admin", "correct-password"));
    expect(await screen.findByRole("heading", { name: "Tổng quan vận hành" })).toBeVisible();
  });

  it("creates a schedule with display date converted to the ISO contract", async () => {
    const api = gateway();
    renderApp(api);
    expect(await screen.findByText("CF-0012 · Nguyễn Kiệm")).toBeVisible();

    fireEvent.change(screen.getByRole("combobox", { name: /Vùng hoặc cửa hàng/ }), {
      target: { value: `STORE:${targets[1]!.id}` },
    });
    const dateInput = screen.getByRole("textbox", { name: /Ngày hiệu lực/ }) as HTMLInputElement;
    const [day, month, year] = dateInput.value.split("/");
    const expectedIso = `${year}-${month}-${day}`;
    fireEvent.change(screen.getByRole("textbox", { name: /^Lý do/ }), { target: { value: "Kết thúc địa điểm thuê" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo lịch ngừng hoạt động" }));

    await waitFor(() => expect(api.createSchedule).toHaveBeenCalledWith({
      targetType: "STORE",
      targetId: targets[1]!.id,
      effectiveDate: expectedIso,
      reason: "Kết thúc địa điểm thuê",
    }));
    expect(await screen.findByText(/Đã đặt lịch ngừng hoạt động CF-0012/)).toBeVisible();
  });

  it("confirms cancellation with a required reason and keeps execution disabled before due date", async () => {
    const api = gateway();
    renderApp(api);
    await screen.findByText("CF-0012 · Nguyễn Kiệm");
    expect(screen.getByRole("button", { name: /Chờ đến/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Hủy lịch" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Hủy lịch ngừng hoạt động" })).toBeVisible();
    fireEvent.change(within(dialog).getByRole("textbox", { name: /Lý do/ }), { target: { value: "Kế hoạch thay đổi" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận hủy lịch" }));

    await waitFor(() => expect(api.cancel).toHaveBeenCalledWith(schedules[0]!.id, "Kế hoạch thay đổi"));
    expect(await screen.findByText("Đã hủy lịch CF-0012.")).toBeVisible();
  });
});

describe("Admin catalog staging workspace", () => {
  it("opens catalog for CATALOG_ADMIN without requesting lifecycle schedules", async () => {
    const api = gateway({
      getSession: vi.fn().mockResolvedValue(catalogSession),
      listCatalogImports: vi.fn().mockResolvedValue(catalogImportsFixture as Awaited<ReturnType<LifecycleAdminGateway["listCatalogImports"]>>),
      getCatalogImport: vi.fn().mockResolvedValue(catalogDetailFixture as Awaited<ReturnType<LifecycleAdminGateway["getCatalogImport"]>>),
    });
    renderApp(api, "catalog");

    expect(await screen.findByRole("heading", { name: "Kiểm tra catalog CSV" })).toBeVisible();
    expect(await screen.findByText("catalog-conflict.csv")).toBeVisible();
    expect((await screen.findAllByText("UPC bị lặp trong cùng file."))[0]).toBeVisible();
    expect(screen.queryByRole("button", { name: "Xem trước xuất bản" })).not.toBeInTheDocument();
    // Scoped targets are probed for navigation because session lacks region assignments.
    expect(api.listSchedules).not.toHaveBeenCalled();
  });

  it("uploads a CSV, announces the result and opens the returned batch", async () => {
    const api = gateway({
      getSession: vi.fn().mockResolvedValue(catalogSession),
      listCatalogImports: vi.fn().mockResolvedValue([]),
      getCatalogImport: vi.fn().mockResolvedValue({
        ...(catalogDetailFixture as Awaited<ReturnType<LifecycleAdminGateway["getCatalogImport"]>>),
        batch: (catalogUploadFixture as Awaited<ReturnType<LifecycleAdminGateway["uploadCatalogImport"]>>).batch,
      }),
      uploadCatalogImport: vi.fn().mockResolvedValue(catalogUploadFixture as Awaited<ReturnType<LifecycleAdminGateway["uploadCatalogImport"]>>),
    });
    renderApp(api, "catalog");
    const input = await screen.findByLabelText(/File UTF-8 CSV/);
    const file = new File(["NCC,Tên NCC,UPC,SKU,Tên sản phẩm\n0007,NCC Demo,00123,SKU-1,Sản phẩm\n"], "catalog.csv", { type: "text/csv" });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Tải lên và kiểm tra" }));

    await waitFor(() => expect(api.uploadCatalogImport).toHaveBeenCalledWith(file));
    expect(await screen.findByRole("status")).toHaveTextContent("không có lỗi");
    await waitFor(() => expect(api.getCatalogImport).toHaveBeenCalledWith(
      (catalogUploadFixture as Awaited<ReturnType<LifecycleAdminGateway["uploadCatalogImport"]>>).batch.id,
      0,
      expect.any(AbortSignal),
    ));
  });

  it("puts upload errors in a focusable alert near the file field", async () => {
    const api = gateway({
      getSession: vi.fn().mockResolvedValue(catalogSession),
      listCatalogImports: vi.fn().mockResolvedValue([]),
      uploadCatalogImport: vi.fn().mockRejectedValue(new Error("Header catalog không hợp lệ.")),
    });
    renderApp(api, "catalog");
    const input = await screen.findByLabelText(/File UTF-8 CSV/);
    fireEvent.change(input, { target: { files: [new File(["bad"], "bad.csv", { type: "text/csv" })] } });
    fireEvent.click(screen.getByRole("button", { name: "Tải lên và kiểm tra" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Header catalog không hợp lệ.");
    expect(alert).toHaveFocus();
  });
});

describe("Admin catalog publication", () => {
  const batch = catalogUploadFixture.batch as CatalogImportBatch;
  const preview = {
    currentVersionId: "60000000-0000-4000-8000-000000000005", currentVersionNumber: 5,
    skuCount: 2, barcodeCount: 3, supplierCount: 2, removedBarcodeCount: 4,
    choices: [{ skuCode: "00019", productName: "Táo", suppliers: [
      { code: "0007", name: "NCC A" }, { code: "0090", name: "NCC B" },
    ] }],
  };
  const receipt = {
    batchId: batch.id, catalogVersionId: "60000000-0000-4000-8000-000000000007",
    versionNumber: 7, publishedAt: "2026-09-21T09:00:00Z", replayed: false,
  };
  const confirmCopy = "Tôi xác nhận dùng toàn bộ batch này làm danh mục hiện hành.";

  function catalog(overrides: Partial<LifecycleAdminGateway>) {
    return gateway({
      getSession: vi.fn().mockResolvedValue(catalogSession),
      listCatalogImports: vi.fn().mockResolvedValue([batch]),
      getCatalogImport: vi.fn().mockResolvedValue({ ...catalogDetailFixture, batch }),
      getCatalogPublishPreview: vi.fn().mockResolvedValue(preview),
      ...overrides,
    });
  }

  async function openPublish() {
    fireEvent.click(await screen.findByRole("button", { name: "Xem trước xuất bản" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Xuất bản catalog" }));
    await dialog.findByRole("combobox", { name: "NCC chính cho SKU 00019" });
    return dialog;
  }

  it("publishes only after reviewing the replacement and supplying an explicit primary", async () => {
    const list = vi.fn().mockResolvedValue([batch]);
    const detail = vi.fn().mockResolvedValue({ ...catalogDetailFixture, batch });
    const api = catalog({
      listCatalogImports: list,
      getCatalogImport: detail,
      publishCatalogImport: vi.fn().mockImplementation(async () => {
        const published = { ...batch, status: "PUBLISHED" };
        list.mockResolvedValue([published]);
        detail.mockResolvedValue({ ...catalogDetailFixture, batch: published });
        return receipt;
      }),
    });
    renderApp(api, "catalog");
    const dialog = await openPublish();

    expect(api.getCatalogPublishPreview).toHaveBeenCalledWith(batch.id, expect.any(AbortSignal));
    expect(dialog.getByText("5", { exact: true })).toBeVisible();
    expect(dialog.getByText("UPC hiện hành vắng trong batch")).toBeVisible();
    expect(dialog.getByText("4", { exact: true })).toBeVisible();
    const submit = dialog.getByRole("button", { name: "Xác nhận xuất bản" });
    const confirmation = dialog.getByRole("checkbox", { name: confirmCopy });
    fireEvent.change(dialog.getByRole("textbox", { name: "Lý do" }), { target: { value: "  Cập nhật tổng hợp  " } });
    fireEvent.click(confirmation);
    expect(submit).toBeDisabled();
    fireEvent.change(dialog.getByRole("combobox", { name: "NCC chính cho SKU 00019" }), { target: { value: "0090" } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    await waitFor(() => expect(api.publishCatalogImport).toHaveBeenCalledWith(batch.id, {
      expectedCurrentVersionId: preview.currentVersionId,
      primarySuppliers: [{ skuCode: "00019", supplierCode: "0090" }],
      reason: "Cập nhật tổng hợp",
    }));
    expect(await screen.findByText("Đã xuất bản phiên bản 7.")).toBeVisible();
    expect(screen.getAllByText("Đã xuất bản")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Xem trước xuất bản" })).not.toBeInTheDocument();
  });

  it("requires reviewing the new current version and confirming again after a conflict", async () => {
    const nextPreview = { ...preview, currentVersionId: "60000000-0000-4000-8000-000000000006", currentVersionNumber: 6 };
    const api = catalog({
      getCatalogPublishPreview: vi.fn().mockResolvedValueOnce(preview).mockResolvedValue(nextPreview),
      publishCatalogImport: vi.fn().mockRejectedValueOnce(new AdminApiError("Danh mục hiện hành đã thay đổi.", 409, "CATALOG_CURRENT_CHANGED"))
        .mockResolvedValue(receipt),
    });
    renderApp(api, "catalog");
    const dialog = await openPublish();

    const confirmation = dialog.getByRole("checkbox", { name: confirmCopy });
    const submit = dialog.getByRole("button", { name: "Xác nhận xuất bản" });
    fireEvent.change(dialog.getByRole("combobox", { name: "NCC chính cho SKU 00019" }), { target: { value: "0007" } });
    fireEvent.change(dialog.getByRole("textbox", { name: "Lý do" }), { target: { value: "Cập nhật lần hai" } });
    fireEvent.click(confirmation);
    fireEvent.click(submit);

    expect(await dialog.findByRole("alert")).toHaveTextContent("Danh mục hiện hành đã thay đổi.");
    expect(submit).toBeDisabled();
    fireEvent.click(dialog.getByRole("button", { name: "Tải lại bản xem trước" }));
    expect(await dialog.findByText("6", { exact: true })).toBeVisible();
    expect(dialog.getByRole("combobox", { name: "NCC chính cho SKU 00019" })).toHaveValue("0007");
    expect(confirmation).not.toBeChecked();
    expect(submit).toBeDisabled();
    fireEvent.click(confirmation);
    fireEvent.click(submit);

    await waitFor(() => expect(api.publishCatalogImport).toHaveBeenLastCalledWith(batch.id, {
      expectedCurrentVersionId: nextPreview.currentVersionId, primarySuppliers: [{ skuCode: "00019", supplierCode: "0007" }],
      reason: "Cập nhật lần hai",
    }));
  });

  it("keeps supplier choices across pages and opens another batch with a fresh form", async () => {
    const otherBatch = { ...batch, id: "60000000-0000-4000-8000-000000000030", originalFilename: "other-catalog.csv" };
    const choices = Array.from({ length: 11 }, (_, index) => ({
      ...preview.choices[0]!, skuCode: `000${19 + index}`,
    }));
    const api = catalog({
      listCatalogImports: vi.fn().mockResolvedValue([batch, otherBatch]),
      getCatalogImport: vi.fn().mockImplementation(async id => ({ ...catalogDetailFixture, batch: id === batch.id ? batch : otherBatch })),
      getCatalogPublishPreview: vi.fn().mockResolvedValue({ ...preview, choices }),
    });
    renderApp(api, "catalog");
    const dialog = await openPublish();
    const firstSupplier = { name: "NCC chính cho SKU 00019" };
    fireEvent.change(dialog.getByRole("combobox", firstSupplier), { target: { value: "0090" } });
    fireEvent.click(dialog.getByRole("button", { name: "Trang sau" }));
    expect(dialog.getAllByRole("combobox")).toHaveLength(1);
    expect(dialog.getByRole("combobox", { name: "NCC chính cho SKU 00029" })).toHaveValue("");
    fireEvent.click(dialog.getByRole("button", { name: "Trang trước" }));
    expect(dialog.getByRole("combobox", firstSupplier)).toHaveValue("0090");

    fireEvent.change(dialog.getByRole("textbox", { name: "Lý do" }), { target: { value: "Lý do dành cho batch trước" } });
    fireEvent.click(dialog.getByRole("checkbox", { name: confirmCopy }));
    fireEvent.click(dialog.getByRole("button", { name: "Hủy" }));
    fireEvent.click(screen.getByRole("button", { name: /other-catalog\.csv/ }));
    const next = await openPublish();
    expect(api.getCatalogPublishPreview).toHaveBeenLastCalledWith(otherBatch.id, expect.any(AbortSignal));
    expect(next.getByRole("combobox", firstSupplier)).toHaveValue("");
    expect(next.getByRole("textbox", { name: "Lý do" })).toHaveValue("");
    expect(next.getByRole("checkbox", { name: confirmCopy })).not.toBeChecked();
  });
});

describe("Admin identity workspace", () => {
  it("shows current task and regional grants before changing just one role", async () => {
    const regionalGrant = { regionId: "east", code: "KV-01", name: "Vùng Đông", regionActive: false, active: true };
    const api = gateway({
      listAdminRegionAssignments: vi.fn().mockResolvedValue([regionalGrant]),
    });
    renderApp(api, "identity");
    const article = (await screen.findByText("task.admin")).closest("article")!;
    fireEvent.click(within(article).getByRole("button", { name: "Quyền quản trị" }));
    const dialog = within(screen.getByRole("dialog", { name: "Quyền truy cập quản trị" }));
    expect(dialog.getByText("task.admin", { exact: true })).toBeVisible();
    const grants = within(dialog.getByRole("region", { name: "Quyền hiện có" }));
    expect(grants.getByText("Quản trị catalog")).toBeVisible();
    expect(grants.getByText("Hồ sơ cửa hàng")).toBeVisible();
    expect(await grants.findByText("KV-01 · Vùng Đông (đã ngừng hoạt động)")).toBeVisible();
    fireEvent.change(dialog.getByLabelText(/^Quyền quản trị/), { target: { value: "CATALOG_ADMIN" } });
    expect(dialog.getByText("Sẽ thu hồi quyền Quản trị catalog.")).toBeVisible();
    fireEvent.change(dialog.getByLabelText(/Lý do/), { target: { value: "Điều chỉnh nhiệm vụ" } });
    fireEvent.click(dialog.getByRole("button", { name: "Thu hồi quyền" }));
    await waitFor(() => expect(api.setAdminGlobalRole).toHaveBeenCalledExactlyOnceWith(
      adminUsers[2]!.id, "CATALOG_ADMIN", { active: false, reason: "Điều chỉnh nhiệm vụ" },
    ));
    expect(api.setAdminRegionAssignment).not.toHaveBeenCalled();
  });

  it("requires a reason, confirms deactivation and announces request-next session effect", async () => {
    const api = gateway();
    renderApp(api);
    await screen.findByText("CF-0012 · Nguyễn Kiệm");
    fireEvent.click(screen.getByRole("button", { name: "Tài khoản" }));

    expect(await screen.findByRole("heading", { name: "Tài khoản người dùng" })).toBeVisible();
    const account = (await screen.findByText("Quản lý cửa hàng Demo")).closest("article")!;
    fireEvent.click(within(account).getByRole("button", { name: "Vô hiệu hóa" }));

    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận vô hiệu hóa" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Hãy nhập lý do");
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: "Nhân sự đã nghỉ việc" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận vô hiệu hóa" }));

    await waitFor(() => expect(api.deactivateUser).toHaveBeenCalledWith(adminUsers[1]!.id, "Nhân sự đã nghỉ việc"));
    expect(await screen.findByRole("status")).toHaveTextContent(/mất quyền ở lần thao tác tiếp theo/);
  });

  it("does not offer self-deactivation and surfaces backend guard failures", async () => {
    const api = gateway({
      deactivateUser: vi.fn().mockRejectedValue(new Error("Không thể vô hiệu hóa quản trị chuỗi cuối cùng đang hoạt động.")),
    });
    renderApp(api);
    await screen.findByText("CF-0012 · Nguyễn Kiệm");
    fireEvent.click(screen.getByRole("button", { name: "Tài khoản" }));
    await screen.findByRole("heading", { name: "Tài khoản người dùng" });

    const self = (await screen.findByText("Tài khoản đang đăng nhập")).closest("article")!;
    expect(within(self).queryByRole("button", { name: "Vô hiệu hóa" })).toBeNull();
    const account = (await screen.findByText("Quản lý cửa hàng Demo")).closest("article")!;
    fireEvent.click(within(account).getByRole("button", { name: "Vô hiệu hóa" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: "Kiểm tra guard" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận vô hiệu hóa" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("quản trị chuỗi cuối cùng");
  });
});


describe("Phiếu KPH toàn chuỗi", () => {
  it("filters before paging and distinguishes a failed load from an empty result", async () => {
    const record = kphPage.items[0]!;
    const api = gateway({
      listMembershipStores: vi.fn().mockResolvedValue([record.store]),
      listChainKphRecords: vi.fn()
        .mockResolvedValueOnce({ ...kphPage, totalPages: 2, totalItems: 26 })
        .mockResolvedValueOnce({ ...kphPage, page: 2, totalPages: 2, totalItems: 26 })
        .mockRejectedValueOnce(new Error("Mất kết nối"))
        .mockResolvedValue({ ...kphPage, items: [], totalItems: 0, totalPages: 0 }),
    });
    renderApp(api, "kph");
    await screen.findByText("26 phiếu");
    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    await screen.findByText("Trang 2 / 2");
    fireEvent.change(screen.getByLabelText("Cửa hàng"), { target: { value: record.store.id } });
    fireEvent.change(screen.getByLabelText("Từ ngày phát hiện"), { target: { value: "16/01/2026" } });
    fireEvent.change(screen.getByLabelText("Trạng thái duyệt"), { target: { value: "PENDING" } });
    fireEvent.click(screen.getByRole("button", { name: "Lọc phiếu" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Mất kết nối");
    expect(api.listChainKphRecords).toHaveBeenLastCalledWith(
      { storeId: record.store.id, page: 1, detectedFrom: "2026-01-16", approvalStatus: "PENDING" }, expect.anything(),
    );
    expect(screen.queryByText("Không có phiếu phù hợp.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Không có phiếu phù hợp.")).toBeVisible();
  });
  it.each([true, false])("opens read-only result and its scoped photo, chain=%s", async chain => {
    const record = kphPage.items[0]!;
    const photoPath = `/api/v1/admin/kph/stores/${record.store.id}/records/${record.id}/photos/1`;
    const reviewed = { ...record, approvalStatus: "APPROVED", reviewedBy: record.detectedBy,
      photos: [{ ...record.photos[0], stampedContentPath: photoPath }] };
    const actor = { ...sessionFixture.user, globalRoles: chain ? ["CHAIN_ADMIN"] : [],
      stores: [{ ...record.store, id: "outside", name: "Ngoài vùng", role: "STORE_MANAGER" }] };
    const api = gateway({
      getSession: vi.fn().mockResolvedValue({ ...sessionFixture, user: actor }),
      listMembershipStores: vi.fn().mockResolvedValue([record.store]),
      listChainKphRecords: vi.fn().mockResolvedValue({ ...kphPage, items: [reviewed] }),
    });
    renderApp(api, "kph");
    const store = await screen.findByRole("combobox", { name: "Cửa hàng" });
    expect(within(store).getByRole("option", { name: new RegExp(record.store.name) })).toBeVisible();
    expect(within(store).queryByRole("option", { name: /Ngoài vùng/ })).toBeNull();
    expect(screen.getByTitle(chain ? "Quản trị chuỗi" : "Quản trị vùng")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: record.catalogSnapshot.productName }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(record.id)).toBeVisible();
    expect(within(dialog).getByText("Đã duyệt")).toBeVisible();
    expect(within(dialog).getByRole("link", { name: "Mở ảnh minh chứng 1" })).toHaveAttribute("href", photoPath);
    expect(within(dialog).queryByRole("button", { name: /duyệt/i })).toBeNull();
  });

  it("keeps a store manager without an admin scope out of the aggregate workspace", async () => {
    const denied = Object.assign(new Error("Ngoài phạm vi"), { status: 403 });
    const api = gateway({ getSession: vi.fn().mockResolvedValue(sessionFixture),
      listMembershipStores: vi.fn().mockRejectedValue(denied), listTargets: vi.fn().mockRejectedValue(denied) });
    renderApp(api, "kph");
    await screen.findByRole("heading", { name: "Tổng quan vận hành" });
    expect(screen.queryByRole("button", { name: "Phiếu KPH" })).not.toBeInTheDocument();
    expect(api.listChainKphRecords).not.toHaveBeenCalled();
  });
});

describe("Admin Fresh shell and overview", () => {
  it("opens the live KPH workspace from an authorized overview task", async () => {
    const api = gateway();
    renderApp(api, "overview");
    expect(await screen.findByRole("heading", { name: "Tổng quan vận hành" })).toBeVisible();
    const tasks = within(screen.getByRole("region", { name: "Tác vụ quản trị" }));
    expect(tasks.getByRole("button", { name: "Quản lý tài khoản" })).toBeVisible();
    expect(tasks.getByRole("button", { name: "Mở hồ sơ cửa hàng" })).toBeVisible();
    expect(api.listUsers).not.toHaveBeenCalled();
    expect(api.listSchedules).not.toHaveBeenCalled();
    expect(api.listChainKphRecords).not.toHaveBeenCalled();
    fireEvent.click(await tasks.findByRole("button", { name: "Xem phiếu KPH" }));
    expect(await screen.findByRole("heading", { name: "Phiếu KPH" })).toBeVisible();
    expect(window.location.hash).toBe("#kph");
    await waitFor(() => expect(api.listChainKphRecords).toHaveBeenCalled());
  });

  it("does not expose chain or catalog navigation to a region actor", async () => {
    const api = gateway({ getSession: vi.fn().mockResolvedValue(sessionFixture) });
    renderApp(api, "identity");
    expect(await screen.findByRole("heading", { name: "Tổng quan vận hành" })).toBeVisible();
    expect(await screen.findByRole("button", { name: "Lifecycle" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Tài khoản" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Catalog" })).not.toBeInTheDocument();
    const tasks = within(screen.getByRole("region", { name: "Tác vụ quản trị" }));
    expect(await tasks.findByRole("button", { name: "Xem phiếu KPH" })).toBeVisible();
    expect(tasks.queryByRole("button", { name: "Quản lý tài khoản" })).not.toBeInTheDocument();
    expect(tasks.queryByRole("button", { name: "Mở Catalog" })).not.toBeInTheDocument();
    expect(api.listUsers).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Phiếu KPH" })).toBeVisible();
    expect(api.listChainKphRecords).not.toHaveBeenCalled();
  });

  it("keeps a task-only catalog actor on approved navigation even for a denied deep link", async () => {
    const denied = Object.assign(new Error("No scope"), { status: 403 });
    const api = gateway({
      getSession: vi.fn().mockResolvedValue(catalogSession),
      listTargets: vi.fn().mockRejectedValue(denied),
      listMembershipStores: vi.fn().mockRejectedValue(denied),
    });
    renderApp(api, "kph");
    await screen.findByRole("heading", { name: "Tổng quan vận hành" });
    await waitFor(() => expect(api.listTargets).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Lifecycle" })).not.toBeInTheDocument();
    const tasks = within(screen.getByRole("region", { name: "Tác vụ quản trị" }));
    expect(tasks.getAllByRole("button")).toHaveLength(1);
    expect(api.listChainKphRecords).not.toHaveBeenCalled();
    fireEvent.click(tasks.getByRole("button", { name: "Mở Catalog" }));
    expect(await screen.findByRole("heading", { name: "Kiểm tra catalog CSV" })).toBeVisible();
  });
});

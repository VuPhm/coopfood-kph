import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

test.skip(process.env.E2E_ADMIN05 !== "true", "Requires the isolated ADMIN05 database");
const subject = "71000000-0000-4000-8000-000000000003";
const manager = "71000000-0000-4000-8000-000000000004";
const south = "72000000-0000-4000-8000-000000000001";
const north = "72000000-0000-4000-8000-000000000002";
const catalog = "/api/v1/admin/catalog/imports";
const stores = "/api/v1/admin/stores";
const roles = `/api/v1/admin/users/${subject}/global-roles/`;
const reason = "Diễn tập cấp quyền theo nhiệm vụ";
const password = "admin-e2e-password";

async function login(context: APIRequestContext, username: string) {
  const response = await context.post("/api/v1/auth/login", { data: { username, password } });
  expect(response.status()).toBe(200);
  return { "X-CSRF-TOKEN": (await response.json()).csrfToken as string };
}

async function navigate(page: Page, name: string) {
  const menu = page.getByRole("button", { name: "Mở điều hướng", exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name, exact: true }).filter({ visible: true }).click();
}

test("full control can grant two independent task roles and revoke one without ending the session", async ({ page, browser }, info) => {
  test.setTimeout(80_000);
  const actor = await login(page.request, "chain.admin03");
  expect((await page.request.get(catalog)).status()).toBe(200);
  const delegate = await browser.newContext({
    baseURL: info.project.use.baseURL, viewport: info.project.use.viewport,
    isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch,
  });
  try {
    const delegateHeaders = await login(delegate.request, "employee.admin03");
    expect((await delegate.request.get(catalog)).status()).toBe(403);
    expect((await delegate.request.get(stores)).status()).toBe(403);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Tổng quan vận hành" })).toBeVisible();
    await navigate(page, "Catalog");
    await expect(page.getByRole("heading", { name: "Kiểm tra catalog CSV" })).toBeVisible();
    await navigate(page, "Tài khoản");
    const user = page.locator("article").filter({ hasText: "employee.admin03" });
    for (const [role, label] of [["CATALOG_ADMIN", "Quản trị catalog"], ["STORE_ADMIN", "Hồ sơ cửa hàng"]]) {
      await user.getByRole("button", { name: "Quyền quản trị" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Quyền quản trị").selectOption(role);
      await dialog.getByLabel("Lý do").fill(reason);
      if (role === "STORE_ADMIN") await page.screenshot({ path: info.outputPath("cap-quyen.png") });
      const change = page.waitForResponse(response =>
        new URL(response.url()).pathname === roles + role && response.request().method() === "PUT");
      await dialog.getByRole("button", { name: "Cấp quyền", exact: true }).click();
      expect((await change).status()).toBe(200);
      await expect(user).toContainText(label);
    }

    const session = await delegate.request.get("/api/v1/auth/session");
    expect(await session.json()).toMatchObject({ user: { globalRoles: expect.arrayContaining(["CATALOG_ADMIN", "STORE_ADMIN"]) } });
    expect((await delegate.request.get("/api/v1/admin/users")).status()).toBe(403);
    expect((await delegate.request.get("/api/v1/admin/lifecycle/targets")).status()).toBe(403);
    expect((await delegate.request.get("/api/v1/admin/membership-stores")).status()).toBe(403);
    expect((await delegate.request.get("/api/v1/admin/kph")).status()).toBe(403);
    expect((await delegate.request.put(roles + "CHAIN_ADMIN", {
      headers: delegateHeaders, data: { active: true, reason },
    })).status()).toBe(403);

    const delegatedPage = await delegate.newPage();
    await delegatedPage.goto("/");
    await expect(delegatedPage.getByRole("heading", { name: "Tổng quan vận hành" })).toBeVisible();
    const taskArea = delegatedPage.getByRole("main");
    const storesEntry = taskArea.getByRole("button", { name: "Mở hồ sơ cửa hàng", exact: true });
    await expect(storesEntry).toBeVisible();
    await expect(taskArea.getByRole("button", { name: "Quản lý tài khoản", exact: true })).toHaveCount(0);
    await taskArea.getByRole("button", { name: "Mở Catalog", exact: true }).click();
    await expect(delegatedPage.getByRole("heading", { name: "Kiểm tra catalog CSV" })).toBeVisible();
    await delegatedPage.goBack();
    await storesEntry.click();
    const code = `T${randomUUID().slice(0, 8)}`;
    const name = "Cửa hàng mẫu phân quyền";
    await delegatedPage.getByRole("button", { name: "Thêm cửa hàng" }).click();
    const dialog = delegatedPage.getByRole("dialog");
    await dialog.getByLabel("Mã cửa hàng").fill(code);
    await dialog.getByLabel("Tên cửa hàng").fill(name);
    await dialog.getByLabel(/^Vùng/).selectOption(south);
    await dialog.getByLabel("Lý do").fill(reason);
    const creation = delegatedPage.waitForResponse(response =>
      new URL(response.url()).pathname === stores && response.request().method() === "POST");
    await dialog.getByRole("button", { name: "Lưu cửa hàng" }).click();
    const created = await creation;
    expect(created.status()).toBe(201);
    const store = await created.json();
    expect(store.active).toBe(false);
    expect((await delegate.request.patch(`${stores}/${store.id}`, {
      headers: delegateHeaders, data: { name, regionId: north, reason },
    })).status()).toBe(403);
    expect((await delegate.request.post(`${stores}/${store.id}/activate`, {
      headers: delegateHeaders, data: { reason },
    })).status()).toBe(409);
    expect((await page.request.put(`${stores}/${store.id}/memberships/${manager}`, {
      headers: actor, params: { includeInactive: true }, data: { role: "STORE_MANAGER", reason },
    })).status()).toBe(200);
    expect((await delegate.request.post(`${stores}/${store.id}/activate`, {
      headers: delegateHeaders, data: { reason },
    })).status()).toBe(200);
    await expect(delegatedPage.getByRole("heading", { name: `${code} · ${name}` })).toBeVisible();
    await expect(delegatedPage.getByRole("button", { name: "Gán quyền cửa hàng" })).toHaveCount(0);
    await expect(delegatedPage.getByRole("button", { name: "Đặt lịch ngừng hoạt động" })).toHaveCount(0);
    expect(await delegatedPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    expect((await page.request.put(roles + "CATALOG_ADMIN", {
      headers: actor, data: { active: false, reason },
    })).status()).toBe(200);
    expect((await delegate.request.get(catalog)).status()).toBe(403);
    expect((await delegate.request.get(stores)).status()).toBe(200);
    expect((await delegate.request.patch(`${stores}/${store.id}`, {
      headers: delegateHeaders, data: { name: name + " đã sửa", reason },
    })).status()).toBe(200);
  } finally {
    await page.request.put(roles + "CATALOG_ADMIN", { headers: actor, data: { active: false, reason } });
    await page.request.put(roles + "STORE_ADMIN", { headers: actor, data: { active: false, reason } });
    await delegate.close();
  }
});

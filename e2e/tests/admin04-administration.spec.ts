import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const storeUrl = process.env.E2E_ADMIN04_STORE_URL;
test.skip(process.env.E2E_ADMIN04 !== "true" || !storeUrl, "Requires isolated ADMIN04 Store and Admin fixtures");
test.use({ trace: "off", video: "off", actionTimeout: 12_000 });

const south = "72000000-0000-4000-8000-000000000001";
const north = "72000000-0000-4000-8000-000000000002";
const northStore = "73000000-0000-4000-8000-000000000002";
const fixtureManager = "71000000-0000-4000-8000-000000000004";
const fixturePassword = "admin-e2e-password";
const reason = "Diễn tập quản trị tổng hợp";

async function signIn(page: Page, username: string, password: string) {
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(username);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
}

async function goTo(page: Page, name: string) {
  const menu = page.getByRole("button", { name: "Mở điều hướng", exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name, exact: true }).filter({ visible: true }).click();
}

async function csrf(context: APIRequestContext) {
  const response = await context.get("/api/v1/auth/session");
  expect(response.status()).toBe(200);
  const session = await response.json();
  return { "X-CSRF-TOKEN": session.csrfToken as string };
}

test("provisions accounts, stores and access without bypassing lifecycle guards", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const nonce = randomUUID().slice(0, 8);
  const username = `operator.${nonce}`;
  const code = `000${nonce}`;
  const name = `Cửa hàng mẫu ${nonce}`;
  const temp = `Fixture initial pass ${nonce}`;
  const permanent = `Fixture permanent phrase ${nonce}`;
  const reset = `Fixture recovery phrase ${nonce}`;
  await page.goto("/");
  await signIn(page, "chain.admin03", fixturePassword);
  await expect(page.getByRole("heading", { name: "Tổng quan vận hành", exact: true })).toBeVisible();
  await goTo(page, "Tài khoản");

  await page.getByRole("button", { name: "Thêm tài khoản", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Tên đăng nhập/).fill(username);
  await dialog.getByLabel("Tên hiển thị").fill("Tài khoản mẫu ADMIN04");
  await dialog.getByLabel("Mật khẩu tạm").fill(temp);
  await dialog.getByLabel("Lý do").fill(reason);
  await dialog.getByRole("button", { name: "Lưu tài khoản" }).click();
  let account = page.locator("article").filter({ hasText: username });
  await expect(account).toBeVisible();
  const adminHeaders = await csrf(page.request);
  const directory = await (await page.request.get("/api/v1/admin/users")).json();
  const user = directory.find((entry: { username: string }) => entry.username === username);
  expect(user).toMatchObject({ active: true, globalRoles: [] });
  expect(JSON.stringify(user)).not.toContain(temp);

  await account.getByRole("button", { name: "Sửa tài khoản" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên hiển thị").fill("Tài khoản mẫu đã sửa");
  await dialog.getByLabel("Lý do").fill(reason);
  await dialog.getByRole("button", { name: "Lưu tài khoản" }).click();
  await expect(account).toContainText("Tài khoản mẫu đã sửa");

  await goTo(page, "Quản lý cửa hàng");
  await page.getByRole("button", { name: "Thêm cửa hàng" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Mã cửa hàng").fill(code);
  await dialog.getByLabel("Tên cửa hàng").fill(name);
  await dialog.getByLabel(/^Vùng/).selectOption(south);
  await dialog.getByLabel("Lý do").fill(reason);
  await dialog.getByRole("button", { name: "Lưu cửa hàng" }).click();
  const row = page.locator("li").filter({ has: page.getByRole("heading", { name: `${code} · ${name}` }) });
  await expect(row).toContainText("Ngừng hoạt động");
  const stores = await (await page.request.get("/api/v1/admin/stores")).json();
  const store = stores.find((entry: { code: string }) => entry.code === code);
  expect(store).toMatchObject({ code, active: false, region: { id: south } });
  const storePath = `/api/v1/admin/stores/${store.id}`;
  const userPath = `/api/v1/admin/users/${user.id}`;
  expect((await page.request.post(storePath + "/activate", { headers: adminHeaders, data: { reason } })).status()).toBe(409);
  expect((await page.request.get(storePath + "/memberships")).status()).toBe(403);

  await row.getByRole("button", { name: "Gán quyền cửa hàng" }).click();
  await page.getByLabel("Cửa hàng", { exact: true }).selectOption(store.id);
  await page.getByRole("button", { name: "Gán quyền", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên đăng nhập chính xác").fill(username);
  await dialog.getByRole("button", { name: "Tìm tài khoản" }).click();
  await dialog.getByLabel("Vai trò tại cửa hàng").selectOption("STORE_MANAGER");
  await dialog.getByLabel("Lý do").fill(reason);
  await dialog.getByRole("button", { name: "Lưu quyền" }).click();
  await expect(page.getByRole("button", { name: `Đổi vai trò của ${username}` })).toBeVisible();

  await goTo(page, "Quản lý cửa hàng");
  await row.getByRole("button", { name: "Kích hoạt", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lý do").fill(reason);
  const activation = page.waitForResponse(response =>
    new URL(response.url()).pathname === storePath + "/activate" && response.request().method() === "POST");
  await dialog.getByRole("button", { name: "Xác nhận kích hoạt" }).click();
  const activated = await activation;
  expect(activated.status(), await activated.text()).toBe(200);
  await expect(row).toContainText("Đang hoạt động");
  await row.getByRole("button", { name: "Sửa cửa hàng" }).click();
  dialog = page.getByRole("dialog");
  const updatedName = name + " đã sửa";
  await dialog.getByLabel("Tên cửa hàng").fill(updatedName);
  await dialog.getByLabel("Lý do").fill(reason);
  await dialog.getByRole("button", { name: "Lưu cửa hàng" }).click();
  const updatedRow = page.locator("li").filter({ has: page.getByRole("heading", { name: `${code} · ${updatedName}` }) });
  await expect(updatedRow).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await updatedRow.getByRole("button", { name: "Đặt lịch ngừng hoạt động" }).click();
  await expect(page.getByLabel("Vùng hoặc cửa hàng")).toHaveValue(`STORE:${store.id}`);
  await page.getByLabel("Lý do", { exact: false }).filter({ visible: true }).first().fill(reason);
  await page.getByRole("button", { name: "Tạo lịch ngừng hoạt động", exact: true }).click();
  await expect(page.getByText(new RegExp(`Đã đặt lịch ngừng hoạt động ${code}`))).toBeVisible();
  expect((await page.request.get("/api/v1/admin/stores").then(response => response.json())).find(
    (entry: { id: string }) => entry.id === store.id)).toMatchObject({ active: true });

  const viewport = info.project.use.viewport;
  const storePage = await browser.newPage({ baseURL: storeUrl, ...(viewport ? { viewport } : {}) });
  try {
    await storePage.goto("/");
    await signIn(storePage, username, temp);
    await expect(storePage.getByRole("heading", { name: "Đổi mật khẩu tạm" })).toBeVisible();
    const temporarySession = await storePage.request.get("/api/v1/auth/session").then(response => response.json());
    expect(temporarySession).toMatchObject({ passwordChangeRequired: true, user: { stores: [], globalRoles: [] } });
    expect((await storePage.request.get("/api/v1/kph/stores")).status()).toBe(403);
    await storePage.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
    const change = storePage.getByRole("dialog", { name: "Đổi mật khẩu" });
    await change.getByLabel("Mật khẩu hiện tại", { exact: true }).fill(temp);
    await change.getByLabel("Mật khẩu mới", { exact: true }).fill(permanent);
    await change.getByLabel("Nhập lại mật khẩu mới", { exact: true }).fill(permanent);
    await change.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
    await expect(storePage.getByLabel("Tên đăng nhập", { exact: true })).toBeVisible();
    await signIn(storePage, username, permanent);
    await expect(storePage.getByRole("button", { name: `${code} · ${updatedName}` })).toBeVisible();

    await goTo(page, "Tài khoản");
    account = page.locator("article").filter({ hasText: username });
    await account.getByRole("button", { name: "Quyền quản trị" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Quyền quản trị").selectOption(north);
    await dialog.getByLabel("Lý do").fill(reason);
    await dialog.getByRole("button", { name: "Cấp quyền", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Đã cấp quyền." })).toBeVisible();
    const scoped = await storePage.request.get("/api/v1/admin/stores").then(response => response.json());
    expect(scoped.map((item: { id: string }) => item.id)).toEqual([northStore]);
    expect((await storePage.request.patch(storePath, { headers: await csrf(storePage.request), data: { name: "Ngoài vùng", reason } })).status()).toBe(403);
    expect((await page.request.put(userPath + `/region-assignments/${north}`, { headers: adminHeaders, data: { active: false, reason } })).status()).toBe(200);
    expect((await storePage.request.get("/api/v1/admin/stores")).status()).toBe(403);

    await account.getByRole("button", { name: "Quyền quản trị" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Quyền quản trị").selectOption("CATALOG_ADMIN");
    await dialog.getByLabel("Lý do").fill(reason);
    await dialog.getByRole("button", { name: "Cấp quyền", exact: true }).click();
    await expect(account).toContainText("Quản trị catalog");
    expect((await storePage.request.get("/api/v1/admin/catalog/imports")).status()).toBe(200);
    expect((await page.request.put(userPath + "/global-roles/CATALOG_ADMIN", { headers: adminHeaders, data: { active: false, reason } })).status()).toBe(200);
    expect((await storePage.request.get("/api/v1/admin/catalog/imports")).status()).toBe(403);

    expect((await page.request.post(userPath + "/deactivate", { headers: adminHeaders, data: { reason } })).status()).toBe(409);
    expect((await page.request.put(storePath + `/memberships/${fixtureManager}`, {
      headers: adminHeaders, data: { role: "STORE_MANAGER", reason },
    })).status()).toBe(200);
    expect((await page.request.post(userPath + "/deactivate", { headers: adminHeaders, data: { reason } })).status()).toBe(200);
    expect((await page.request.post(userPath + "/reactivate", { headers: adminHeaders, data: { reason } })).status()).toBe(200);
    expect((await storePage.request.get("/api/v1/auth/session")).status()).toBe(401);
    const restored = await storePage.request.post("/api/v1/auth/login", { data: { username, password: permanent } });
    expect(restored.status()).toBe(200);
    expect((await restored.json()).user.stores).toEqual(expect.arrayContaining([expect.objectContaining({ code })]));

    expect((await page.request.post(userPath + "/password/reset", { headers: adminHeaders, data: { temporaryPassword: reset, reason } })).status()).toBe(204);
    expect((await storePage.request.get("/api/v1/auth/session")).status()).toBe(401);
    expect((await storePage.request.post("/api/v1/auth/login", { data: { username, password: permanent } })).status()).toBe(401);
    const resetLogin = await storePage.request.post("/api/v1/auth/login", { data: { username, password: reset } });
    expect(resetLogin.status()).toBe(200);
    expect(await resetLogin.json()).toMatchObject({ passwordChangeRequired: true });
  } finally {
    await storePage.close();
  }
});

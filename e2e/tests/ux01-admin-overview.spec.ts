import { expect, test, type Page } from "@playwright/test";

test.skip(process.env.E2E_UX01 !== "true", "Requires the synthetic ADMIN03 accounts on the UX01 Admin preview");
test.use({ actionTimeout: 12_000, trace: "off", video: "off" });

const overview = "Tổng quan vận hành";

async function signIn(page: Page, username: string) {
  await page.goto("/");
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(username);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("admin-e2e-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByRole("heading", { name: overview, exact: true })).toBeVisible();
}

test("opens live Admin workspaces from the overview and explains the existing task grant", async ({ page }, info) => {
  await signIn(page, "chain.admin03");
  const main = page.getByRole("main");
  const records = main.getByRole("button", { name: "Xem phiếu KPH", exact: true });
  await expect(records).toBeVisible();
  await expect(main.getByRole("button", { name: "Mở hồ sơ cửa hàng", exact: true })).toBeVisible();
  await expect(main.getByRole("button", { name: "Mở Catalog", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("tong-quan-toan-quyen.png") });

  const result = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1/admin/kph" && response.request().method() === "GET");
  await records.click();
  expect((await result).status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Phiếu KPH", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: overview, exact: true })).toBeVisible();

  await main.getByRole("button", { name: "Quản lý tài khoản", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tài khoản người dùng", exact: true })).toBeVisible();
  const account = main.getByRole("article").filter({ hasText: "catalog.admin03" });
  await account.getByRole("button", { name: "Quyền quản trị", exact: true }).click();
  const grant = page.getByRole("dialog", { name: "Quyền truy cập quản trị", exact: true });
  await expect(grant).toContainText("catalog.admin03");
  await expect(grant.getByText("Quyền hiện có", { exact: true })).toBeVisible();
  await expect(grant.getByText("Quản trị catalog", { exact: true })).toBeVisible();
  await grant.getByRole("combobox", { name: /^Quyền quản trị/ }).selectOption("CATALOG_ADMIN");
  await expect(grant.getByRole("button", { name: "Thu hồi quyền", exact: true })).toBeVisible();
  expect(await grant.evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("quyen-hien-co.png") });
});

test("offers Catalog to the catalog administrator while omitting other Admin workspaces", async ({ page }, info) => {
  await signIn(page, "catalog.admin03");
  const main = page.getByRole("main");
  const catalog = main.getByRole("button", { name: "Mở Catalog", exact: true });
  await expect(catalog).toBeVisible();
  await expect(main.getByRole("button", { name: "Xem phiếu KPH", exact: true })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Mở hồ sơ cửa hàng", exact: true })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Quản lý tài khoản", exact: true })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("tong-quan-catalog.png") });
  await catalog.click();
  await expect(page.getByRole("heading", { name: "Kiểm tra catalog CSV", exact: true })).toBeVisible();
});

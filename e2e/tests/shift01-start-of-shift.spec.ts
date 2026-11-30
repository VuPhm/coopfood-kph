import { expect, test, type Locator } from "@playwright/test";

test.skip(process.env.E2E_SHIFT01 !== "true", "Requires the synthetic ADMIN03 Store online fixture");
test.use({ trace: "off", video: "off" });

async function expectBeforeFirstLot(action: Locator) {
  expect(await action.evaluate(button => {
    const lot = document.querySelector("[data-home-date-lot]");
    return lot !== null && Boolean(button.compareDocumentPosition(lot) & Node.DOCUMENT_POSITION_FOLLOWING);
  })).toBe(true);
}

test("opens the exact DATE lot and returns to its row, with launchers scoped by capability", async ({ page, browser }, info) => {
  const store = "73000000-0000-4000-8000-000000000001";
  const lots = `/api/v1/stores/${store}/date-lots`;

  await page.goto("/");
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill("manager.admin03");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("admin-e2e-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  const storeButton = page.getByRole("button", { name: /^001 ·/ });
  await expect(storeButton).toBeVisible();
  const { csrfToken } = await (await page.request.get("/api/v1/auth/session")).json();
  // Seed the same pair for both viewports and reruns so the source labels can be compared.
  const seeded = [];
  for (const [suffix, quantity] of [["1", "1.25"], ["2", "2.5"]]) {
    const lotCode = `SHIFT01-LOT-${suffix}`;
    const saved = await page.request.post(lots, {
      headers: { "X-CSRF-TOKEN": csrfToken, "Idempotency-Key": `shift01-home-date-${suffix}` },
      data: { lookupStatus: "MANUAL", barcode: null, skuCode: `000SHIFT0${suffix}`, productName: "Sữa chua ca mẫu",
        lotCode, manufacturedOn: null, expiresOn: `2000-01-0${suffix}`, trackedQuantity: quantity, unit: "kg" },
    });
    expect(saved.ok()).toBe(true);
    const { lot } = await saved.json();
    seeded.push(lot);
  }
  await storeButton.click();
  const first = page.locator(`[data-home-date-lot="${seeded[0].id}"]`);
  const second = page.locator(`[data-home-date-lot="${seeded[1].id}"]`);
  await expect(first).toContainText("SHIFT01-LOT-1");
  await expect(second).toContainText("SHIFT01-LOT-2");
  await expect(second).toContainText("02/01/2000");
  await expect(second).toContainText("2,5 kg");
  await expect(second).toContainText("Quá hạn");
  await expect(page.getByRole("button", { name: "Báo cáo kỳ" })).toBeVisible();
  await expectBeforeFirstLot(page.getByRole("button", { name: "Phiếu chờ duyệt", exact: true }));
  await page.screenshot({ path: info.outputPath("shift-home.png") });

  await second.click();
  const detail = page.getByRole("dialog", { name: "Chi tiết lô DATE" });
  await expect(detail).toContainText("SHIFT01-LOT-2");
  const decision = detail.getByLabel("Hạn sử dụng và lượng còn theo dõi", { exact: true });
  await expect(decision).toContainText("02/01/2000");
  await expect(decision).toContainText(/2[,.]5 kg/);
  await expect(decision).toBeInViewport({ ratio: 1 });
  await expect(detail).toContainText(/Thiếu NSX/);
  expect(await detail.evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("shift-lot.png") });
  await page.goBack();
  await expect(detail).toHaveCount(0);
  await expect(second).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await first.click();
  await detail.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(first).toBeFocused();

  await page.getByRole("button", { name: "Xem toàn bộ lô hết hạn" }).click();
  await expect(page).toHaveURL(/#date\?phase=EXPIRED$/);
  await expect(page.getByRole("region", { name: "Danh sách lô DATE" })).toBeVisible();
  await page.getByRole("link", { name: "Trang chủ", exact: true }).filter({ visible: true }).first().click();
  const pending = page.waitForRequest(request => new URL(request.url()).searchParams.get("approvalStatus") === "PENDING");
  await page.getByRole("button", { name: "Phiếu chờ duyệt" }).click();
  expect(new URL((await pending).url()).pathname).toContain(store);

  const employee = await browser.newPage({ viewport: page.viewportSize()!, baseURL: info.project.use.baseURL });
  try {
    await employee.goto("/");
    await employee.getByLabel("Tên đăng nhập", { exact: true }).fill("employee.admin03");
    await employee.getByLabel("Mật khẩu", { exact: true }).fill("admin-e2e-password");
    await employee.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await employee.getByRole("button", { name: /^001 ·/ }).click();
    await expect(employee.locator("[data-home-date-lot]").first()).toBeVisible();
    await expect(employee.getByRole("button", { name: "Báo cáo kỳ" })).toHaveCount(0);
    await expect(employee.getByRole("button", { name: "Phiếu chờ duyệt" })).toHaveCount(0);
    const createKph = employee.getByRole("button", { name: "Lập phiếu KPH", exact: true });
    await expectBeforeFirstLot(createKph);
    await createKph.click();
    await expect(employee).toHaveURL(/#kph$/);
    await expect(employee.getByRole("button", { name: "Tạo phiếu TP khô & khác" })).toBeVisible();
  } finally {
    await employee.close();
  }
});

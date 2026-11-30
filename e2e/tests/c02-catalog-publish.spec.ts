import { randomUUID } from "node:crypto";
import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";

const storeBase = process.env.E2E_C02_STORE_URL;
test.skip(process.env.E2E_C02 !== "true" || !storeBase, "Requires isolated C02 Admin and Store fixtures");
test.use({ trace: "off", video: "off", actionTimeout: 12_000 });

const imports = "/api/v1/admin/catalog/imports";
const storeId = "73000000-0000-4000-8000-000000000001";
const records = `/api/v1/stores/${storeId}/kph`;
const anchor = "0890123456789";
const previousBarcode = "0890123456790";
const fixturePassword = "admin-e2e-password";
const reason = "Kiểm thay phiên bản catalog bằng dữ liệu tổng hợp";
const header = "NCC,Tên NCC,UPC,SKU,Tên sản phẩm\n";

async function login(context: APIRequestContext, username: string) {
  const response = await context.post("/api/v1/auth/login", { data: { username, password: fixturePassword } });
  expect(response.status()).toBe(200);
  return { "X-CSRF-TOKEN": (await response.json()).csrfToken as string };
}

async function lookup(context: APIRequestContext, barcode: string) {
  const response = await context.get(`/api/v1/catalog/barcodes/${barcode}`, { params: { storeId } });
  expect(response.status()).toBe(200);
  return response.json();
}

function csv(name: string, rows: string) {
  return { name, mimeType: "text/csv", buffer: Buffer.from(header + rows) };
}

async function recordWithCurrentCatalog(page: Page, store: APIRequestContext, headers: Record<string, string>) {
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 72;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#167356";
    ctx.fillRect(0, 0, 128, 72);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const detectedDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const payload = {
    type: "TPTS", detectedDate, quantity: 1, unit: "EA",
    condition: "BRUISED_WATERLOGGED", resolution: "CANCEL", barcode: anchor,
  };
  const response = await store.post(records, {
    headers: { ...headers, "Idempotency-Key": randomUUID() },
    multipart: {
      payload: { name: "payload.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(payload)) },
      photos: { name: "synthetic.png", mimeType: "image/png", buffer: Buffer.from(image, "base64") },
    },
  });
  expect(response.status()).toBe(201);
  return response.json();
}

test("publishes the confirmed catalog version and preserves the existing KPH snapshot", async ({ page }, info) => {
  const adminBase = info.project.use.baseURL;
  const employee = await request.newContext({ baseURL: storeBase });
  const chain = await request.newContext({ baseURL: adminBase });
  try {
    const employeeHeaders = await login(employee, "employee.admin03");
    await login(chain, "chain.admin03");
    const before = await lookup(employee, anchor);
    expect(before).toMatchObject({ status: "FOUND", product: { skuCode: "000042" } });
    const omittedBefore = await lookup(employee, previousBarcode);
    await page.goto("/");
    await page.getByLabel("Tên đăng nhập", { exact: true }).fill("catalog.admin03");
    await page.getByLabel("Mật khẩu", { exact: true }).fill(fixturePassword);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Tổng quan vận hành", exact: true })).toBeVisible();
    const menu = page.getByRole("button", { name: "Mở điều hướng", exact: true });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole("button", { name: "Catalog", exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole("heading", { name: "Kiểm tra catalog CSV" })).toBeVisible();
    const snapshot = await recordWithCurrentCatalog(page, employee, employeeHeaders);
    expect(snapshot.lookupStatus).toBe("FOUND");
    expect(snapshot.catalogSnapshot).toMatchObject({
      productName: before.product.name, supplierCode: before.product.primarySupplier.code,
    });

    const token = randomUUID().slice(0, 8);
    const product = `Sản phẩm xuất bản mẫu ${token}`;
    const secondBarcode = `00${BigInt(`0x${token}`).toString().padStart(10, "0")}`;
    const data = csv(`catalog-${token}.csv`,
      `000007,NCC thứ nhất,${anchor},000042,${product}\n000008,NCC chính đã chọn,${secondBarcode},000042,${product}\n`);
    await page.getByLabel("File UTF-8 CSV").setInputFiles(data);
    const uploaded = page.waitForResponse(response => new URL(response.url()).pathname === imports && response.request().method() === "POST");
    await page.getByRole("button", { name: "Tải lên và kiểm tra" }).click();
    const upload = await uploaded;
    expect(upload.status()).toBe(201);
    const { batch } = await upload.json();
    expect(batch.status).toBe("VALIDATED");
    expect(await lookup(employee, anchor)).toEqual(before);
    expect(await lookup(employee, secondBarcode)).toMatchObject({ status: "NOT_FOUND" });

    const path = `${imports}/${batch.id}`;
    const adminSession = await page.request.get("/api/v1/auth/session").then(response => response.json());
    const adminHeaders = { "X-CSRF-TOKEN": adminSession.csrfToken as string };
    expect((await chain.get(path + "/publish-preview")).status()).toBe(200);
    expect((await employee.get(path + "/publish-preview")).status()).toBe(403);
    expect((await employee.post(path + "/publish", {
      headers: employeeHeaders, data: { expectedCurrentVersionId: null, primarySuppliers: [], reason },
    })).status()).toBe(403);

    const preview = await page.request.get(path + "/publish-preview");
    expect(preview.status()).toBe(200);
    const plan = await preview.json();
    expect(plan).toMatchObject({
      skuCount: 1, barcodeCount: 2, supplierCount: 2,
      choices: [{ skuCode: "000042", suppliers: [{ code: "000007" }, { code: "000008" }] }],
    });
    expect(plan.removedBarcodeCount).toBeGreaterThan(0);
    const body = { expectedCurrentVersionId: plan.currentVersionId, primarySuppliers: [], reason };
    expect((await page.request.post(path + "/publish", { headers: adminHeaders, data: body })).status()).toBe(422);
    expect(await lookup(employee, anchor)).toEqual(before);

    await page.getByRole("button", { name: "Xem trước xuất bản", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Xuất bản catalog" });
    await expect(dialog).toContainText("UPC hiện hành vắng trong batch");
    await dialog.getByLabel(/NCC chính cho SKU 000042/).selectOption("000008");
    await dialog.getByLabel(/^Lý do/).fill(reason);
    await dialog.getByRole("checkbox", { name: /Tôi xác nhận dùng toàn bộ batch này/ }).check();
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("publish-preview.png") });
    const publication = page.waitForResponse(response => new URL(response.url()).pathname === path + "/publish");
    await dialog.getByRole("button", { name: "Xác nhận xuất bản" }).click();
    const published = await publication;
    expect(published.status()).toBe(201);
    const receipt = await published.json();
    expect(receipt).toMatchObject({ batchId: batch.id, replayed: false });
    await expect(page.getByText(`Đã xuất bản phiên bản ${receipt.versionNumber}.`)).toBeVisible();

    expect(await lookup(employee, anchor)).toMatchObject({
      status: "FOUND", product: { skuCode: "000042", name: product, primarySupplier: { code: "000008" } },
    });
    expect(await lookup(employee, secondBarcode)).toMatchObject({
      status: "FOUND", product: { skuCode: "000042", primarySupplier: { code: "000008" } },
    });
    if (omittedBefore.status === "FOUND") expect(await lookup(employee, previousBarcode)).toMatchObject({ status: "NOT_FOUND" });
    const history = await employee.get(records, { params: { type: "TPTS", detectedFrom: snapshot.detectedDate, detectedTo: snapshot.detectedDate } });
    expect(history.status()).toBe(200);
    const { items } = await history.json();
    const storedSnapshot = items.find((item: { id: string }) => item.id === snapshot.id)?.catalogSnapshot;
    expect(storedSnapshot).toEqual(snapshot.catalogSnapshot);

    const retry = await page.request.post(path + "/publish", {
      headers: adminHeaders, data: { ...body, primarySuppliers: [{ skuCode: "000042", supplierCode: "000008" }] },
    });
    expect(retry.status()).toBe(200);
    expect(await retry.json()).toMatchObject({ ...receipt, replayed: true });
  } finally {
    await employee.dispose();
    await chain.dispose();
  }
});

const assert = require("node:assert/strict");
const { mkdir, readFile } = require("node:fs/promises");
const { join } = require("node:path");
const { chromium, webkit, expect } = require(process.env.STORE_PLAYWRIGHT_MODULE || "../../e2e/node_modules/@playwright/test");

const engine = process.env.STORE_BROWSER || "chromium";
if (engine !== "chromium" && engine !== "webkit") throw new Error("STORE_BROWSER phải là chromium hoặc webkit.");
const browserType = engine === "webkit" ? webkit : chromium;
const Excel = require("exceljs");

const url = process.env.STORE_URL || "http://127.0.0.1:4250/";
const evidence = process.env.STORE_EVIDENCE;
const screenSizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 1024 } };
const photoFixture = join(__dirname, "public", "minh-chung.png");

async function fits(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}

async function positions(page, selectors) {
  return page.evaluate(selectors => selectors.map(selector => {
    const element = document.querySelector(selector);
    if (!element || !element.getClientRects().length) throw new Error("Không thấy mốc " + selector);
    const box = element.getBoundingClientRect();
    return { selector, x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height };
  }), selectors);
}

async function aligned(page, before, action) {
  const after = await positions(page, before.map(box => box.selector));
  for (const [index, old] of before.entries()) {
    for (const axis of ["x", "y", "width", "height"]) {
      const current = after[index][axis];
      assert.ok(Math.abs(current - old[axis]) <= 1, action + " · " + old.selector + " " + axis + " " + old[axis] + " → " + current);
    }
  }
}

async function screenshot(page, name) {
  if (evidence) await page.screenshot({ path: join(evidence, name + ".png"), animations: "disabled" });
}

async function downloadSelected(page, confirm) {
  const pending = page.waitForEvent("download");
  await confirm.getByRole("button", { name: "Tải Excel" }).click();
  const download = await pending;
  assert.match(download.suggestedFilename(), /\.xlsx$/);
  assert.equal(await download.failure(), null);
  const book = new Excel.Workbook();
  await book.xlsx.readFile(await download.path());
  return book;
}

async function homeAndForm(page, name) {
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Vận hành cửa hàng" })).toBeVisible();
  const logo = page.getByRole("img", { name: "Co.op Food", exact: true });
  await expect(logo).toHaveAttribute("src", /coopfood-logo-dark\.png$/);
  await expect.poll(() => logo.evaluate(image => image.naturalWidth)).toBe(598);
  const home = [];
  for (const label of ["Lập phiếu KPH", "Tra hạn lùi", "Theo dõi lô DATE", "Cần chú ý", "Báo cáo kỳ DATE"]) {
    const link = page.getByRole("link", { name: new RegExp("^" + label) });
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = await link.boundingBox();
    assert.ok(box.height >= 44);
    home.push(box);
  }
  assert.ok(home[1].x > home[0].x && Math.abs(home[1].y - home[0].y) <= 1);
  await expect(page.getByRole("link", { name: "Theo dõi lô DATE 6 lô" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cần chú ý 4 lô" })).toBeVisible();
  await fits(page);
  await screenshot(page, name + "-01-home");
  await page.getByRole("link", { name: /^Lập phiếu KPH/ }).click();
  await expect(logo).toHaveAttribute("src", /coopfood-logo-light\.png$/);
  await expect.poll(() => logo.evaluate(image => image.naturalWidth)).toBe(598);
  const formAnchors = await positions(page, ["#barcode", "#condition-heading", "#quantity", "#evidence-add"]);
  await page.getByRole("button", { name: "Tra mã", exact: true }).click();
  await expect(page.getByText("Nhập mã vạch hoặc mở máy quét.")).toBeVisible();
  await expect(page.getByText("Nhập số nguyên lớn hơn 0.")).toHaveCount(0);
  await page.getByRole("button", { name: "Xem lại phiếu" }).click();
  const barcode = page.getByRole("textbox", { name: "Mã vạch" });
  await expect(barcode).toBeFocused();
  await expect(page.getByText("Nhập mã vạch hoặc mở máy quét.")).toBeInViewport({ ratio: 1 });
  await expect(barcode).toBeInViewport({ ratio: 1 });
  await aligned(page, formAnchors, "Báo lỗi form");
  await fits(page);
  await screenshot(page, name + "-02-form-error");
}

async function kphDraft(page, name) {
  const barcode = page.getByRole("textbox", { name: "Mã vạch" });
  if (name === "mobile") {
    await page.evaluate(() => {
      let cameraTrack;
      window.demoCameraMode = "deny";
      navigator.mediaDevices.getUserMedia = async () => {
        if (window.demoCameraMode === "deny") return new Promise((_, reject) => {
          window.demoDenyCamera = () => reject(new DOMException("Denied", "NotAllowedError"));
        });
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        const stream = canvas.captureStream(10);
        [cameraTrack] = stream.getTracks();
        const context = canvas.getContext("2d");
        const painter = setInterval(() => {
          if (cameraTrack.readyState !== "live") {
            clearInterval(painter);
            return;
          }
          context.fillStyle = context.fillStyle === "#000000" ? "#202020" : "#000000";
          context.fillRect(0, 0, 320, 240);
        }, 70);
        window.demoTrack = () => cameraTrack.readyState;
        return stream;
      };
    });
    await page.getByRole("button", { name: "Quét mã vạch" }).click();
    await expect(page.getByText("Đang mở camera…")).toBeVisible();
    const cameraAnchors = await positions(page, ["dialog[open]", ".camera-stage", "dialog[open] .modal-actions"]);
    await expect.poll(() => page.evaluate(() => typeof window.demoDenyCamera)).toBe("function");
    await page.evaluate(() => window.demoDenyCamera());
    await expect(page.getByText(/Không mở được camera/)).toBeVisible();
    await aligned(page, cameraAnchors, "Camera báo lỗi quyền");
    await page.getByRole("dialog").getByRole("button", { name: "Dùng mã mẫu" }).click();
    await expect(barcode).toHaveValue("000042000007");
    await expect(page.getByText("SKU 000042 · NCC-0007")).toBeVisible();

    await page.evaluate(() => { window.demoCameraMode = "live"; });
    await page.getByRole("button", { name: "Quét mã vạch" }).click();
    await expect(page.getByText("Đưa mã vạch vào khung hình.")).toBeVisible({ timeout: 10000 });
    assert.equal(await page.evaluate(() => window.demoTrack()), "live");
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Vận hành cửa hàng" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.demoTrack())).toBe("ended");
    await page.goForward();
    await expect(barcode).toHaveValue("000042000007");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }

  const types = page.getByRole("group", { name: "Loại phiếu" });
  const dry = types.getByRole("radio", { name: /^TPCN/ });
  await dry.focus();
  await page.keyboard.press("ArrowRight");
  await expect(types.getByRole("radio", { name: /^TPTS/ })).toBeChecked();
  await expect(page.getByLabel("Tình trạng", { exact: true })).toHaveValue("BRUISED_WATERLOGGED");
  await dry.check();
  await expect(page.getByLabel("Tình trạng", { exact: true })).toHaveValue("NEAR_EXPIRY");
  const formAnchors = await positions(page, ["#barcode", "#condition-heading", "#quantity", "#unit", "#evidence-heading", "#evidence-add"]);
  await barcode.fill("000042000007");
  await barcode.press("Enter");
  await expect(page.getByText("SKU 000042 · NCC-0007")).toBeVisible();
  await aligned(page, formAnchors, "Tra trúng danh mục");
  const catalogOpen = page.locator(".catalog-slot").getByRole("button", { name: "Chi tiết" });
  await catalogOpen.click();
  await expect(page.getByRole("dialog", { name: "Hàng trong danh mục" }).getByText("NCC-0007", { exact: true })).toBeVisible();
  await aligned(page, formAnchors, "Mở chi tiết danh mục");
  await page.keyboard.press("Escape");
  await expect(catalogOpen).toBeFocused();
  await barcode.fill("000000004209");
  await barcode.press("Enter");
  await expect(page.getByText("Không tìm thấy mã", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Quét lại" })).toHaveCount(1);
  await aligned(page, formAnchors, "Tra hụt danh mục");
  await screenshot(page, name + "-08-kph-catalog");
  await page.getByRole("button", { name: "Nhập tay" }).click();
  const manualSheet = page.getByRole("dialog", { name: "Nhập tên hàng" });
  const manual = manualSheet.getByRole("textbox", { name: "Tên hàng nhập tay" });
  await expect(manual).toBeFocused();
  await manual.fill("Tên nháp sẽ bỏ");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Nhập tay" })).toBeFocused();
  await page.getByRole("button", { name: "Nhập tay" }).click();
  await expect(manual).toHaveValue("");
  await manualSheet.getByRole("button", { name: "Lưu tên hàng" }).click();
  await expect(manual).toBeFocused();
  await expect(manualSheet.getByText("Nhập tên hàng.")).toBeInViewport();
  await aligned(page, formAnchors, "Báo lỗi trong ô nhập tên");
  await screenshot(page, name + "-09-kph-manual-sheet");
  await manual.fill("Bột mẫu nhập tay");
  await manual.press("Enter");
  await expect(manualSheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sửa tên" })).toBeFocused();
  await aligned(page, formAnchors, "Lưu tên nhập tay");
  await page.getByLabel("Đơn vị", { exact: true }).selectOption("kg");
  await page.getByRole("textbox", { name: "Số lượng" }).fill("0,25");
  await page.getByLabel("Tình trạng", { exact: true }).selectOption("OTHER");
  await page.getByLabel("Biện pháp xử lý", { exact: true }).selectOption("OTHER");
  await aligned(page, formAnchors, "Chọn Khác ở hai trường");
  await page.getByRole("button", { name: "Ghi chú và mô tả khác" }).click();
  const notes = page.getByRole("dialog", { name: "Ghi chú phiếu" });
  await notes.getByLabel("Mô tả tình trạng (tùy chọn)").fill("Tình trạng mẫu");
  await notes.getByLabel("Mô tả biện pháp (tùy chọn)").fill("Biện pháp mẫu");
  await notes.getByRole("textbox", { name: "Ghi chú (tùy chọn)" }).fill("Giữ nguyên ghi chú.");
  await notes.getByRole("button", { name: "Lưu ghi chú" }).click();
  await expect(page.getByRole("button", { name: "Ghi chú, đã có nội dung" })).toBeFocused();
  await aligned(page, formAnchors, "Lưu mô tả và ghi chú");
  const source = (await readFile(photoFixture)).toString("base64");
  const samples = await page.evaluate(async source => {
    const image = new Image();
    image.src = "data:image/png;base64," + source;
    await image.decode();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    return ["#164e63", "#a16207", "#166534"].map((color, index) => {
      canvas.width = index === 2 ? image.height : image.width;
      canvas.height = index === 2 ? image.width : image.height;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, 18);
      return canvas.toDataURL("image/png").split(",")[1];
    });
  }, source);
  const photos = ["trước", "giữa", "sau"].map((name, index) => ({
    name: name + ".png", mimeType: "image/png", buffer: Buffer.from(samples[index], "base64"),
  }));
  await page.locator('input[type="file"]').setInputFiles(photos[0]);
  await aligned(page, formAnchors, "Thêm ảnh đầu");
  await page.locator('input[type="file"]').setInputFiles(photos.slice(1));
  await expect(page.getByRole("button", { name: "Dùng ảnh mẫu" })).toBeDisabled();
  await aligned(page, formAnchors, "Lấp đủ ba vị trí ảnh");
  await page.getByRole("button", { name: "Bỏ ảnh 2" }).click();
  await aligned(page, formAnchors, "Bỏ ảnh giữa");
  const photo = page.getByRole("button", { name: "Xem ảnh 1" });
  await photo.click();
  await expect(page.getByRole("img", { name: "trước.png" })).toBeVisible();
  const imageAnchors = await positions(page, ["dialog[open]", ".photo-view", "dialog[open] .modal-actions"]);
  await page.getByRole("button", { name: "Ảnh tiếp theo" }).click();
  await expect(page.getByRole("img", { name: "sau.png" })).toBeVisible();
  await aligned(page, imageAnchors, "Đổi ảnh khác tỉ lệ");
  await page.keyboard.press("Escape");
  await expect(photo).toBeFocused();

  const quickReturn = page.getByRole("button", { name: "Tra hạn lùi" });
  await quickReturn.scrollIntoViewIfNeeded();
  const draftScroll = await page.evaluate(() => scrollY);
  await quickReturn.click();
  const shelf = page.getByRole("dialog", { name: "Tra hạn lùi" });
  await shelf.getByLabel("Cách tra").selectOption("fromEnd");
  await shelf.getByRole("textbox", { name: "Hạn sử dụng (HSD)", exact: true }).fill("31/03/2026");
  await shelf.getByRole("textbox", { name: "Thời hạn" }).fill("0");
  await expect(shelf.getByText("Nhập số nguyên lớn hơn 0.")).toBeVisible();
  await shelf.getByRole("textbox", { name: "Thời hạn" }).fill("1");
  await shelf.getByLabel("Đơn vị").selectOption("months");
  await expect(shelf.getByRole("region", { name: "Kết quả" }).getByText("28/02/2026", { exact: true })).toBeVisible();
  await shelf.getByRole("button", { name: "Lịch sử tra" }).click();
  const quickHistory = page.getByRole("dialog", { name: "Lịch sử tra trong phiên" });
  await expect(quickHistory.getByRole("button", { name: "Tra lại" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await quickHistory.getByRole("button", { name: "Về tra hạn lùi" }).click();
  await expect(shelf.getByRole("button", { name: "Lịch sử tra" })).toBeFocused();
  await page.goBack();
  await expect(quickReturn).toBeFocused();
  await expect.poll(async () => Math.abs((await page.evaluate(() => scrollY)) - draftScroll)).toBeLessThanOrEqual(3);
  await expect(barcode).toHaveValue("000000004209");
  await expect(page.getByRole("button", { name: "Xem ảnh 2" })).toBeVisible();
  await page.goForward();
  await expect(shelf.getByRole("textbox", { name: "Hạn sử dụng (HSD)", exact: true })).toHaveValue("31/03/2026");
  await shelf.getByRole("button", { name: "Về phiếu đang lập" }).click();
  await expect(quickReturn).toBeFocused();

  const review = page.getByRole("dialog", { name: "Xem lại phiếu" });
  await page.getByRole("button", { name: "Xem lại phiếu" }).click();
  await expect(review.getByText("Giữ nguyên ghi chú.")).toBeVisible();
  await expect(review.getByText(/Tình trạng mẫu/)).toBeVisible();
  await expect(review.getByText(/Biện pháp mẫu/)).toBeVisible();
  await expect(review.getByRole("button", { name: "Gửi phiếu" })).toBeInViewport({ ratio: 1 });
  await screenshot(page, name + "-07-kph-review");
  const reviewImage = review.getByRole("button", { name: "Xem ảnh 1" });
  await reviewImage.click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "Ảnh minh chứng" }).getByRole("img", { name: "trước.png" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(reviewImage).toBeFocused();
  await review.getByRole("button", { name: "Sửa hàng hóa" }).click();
  const editManual = page.getByRole("button", { name: "Sửa tên" });
  await expect(editManual).toBeFocused();
  await editManual.press("Enter");
  await expect(manual).toHaveValue("Bột mẫu nhập tay");
  await page.keyboard.press("Escape");
  await expect(editManual).toBeFocused();
  await page.getByRole("button", { name: "Xem lại phiếu" }).click();
  await review.getByRole("button", { name: "Gửi phiếu" }).click();
  const detail = page.getByRole("dialog", { name: "Bột mẫu nhập tay" });
  await expect(detail.getByText("Đã gửi phiếu và đang chờ duyệt.")).toBeVisible();
  await expect(detail.getByText("000000004209", { exact: true })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Duyệt", exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(review).toHaveCount(0);
  await expect(barcode).toHaveValue("");
  await page.goForward();
  await expect(detail).toBeVisible();
  await detail.getByRole("button", { name: "Đóng" }).click();
  const newRow = page.getByRole("button", { name: /Bột mẫu nhập tay/ });
  await expect(newRow).toBeFocused();
  await expect(newRow).toHaveCount(1);
  await page.getByLabel("Vai trò mẫu").selectOption("manager");
  await newRow.click();
  const evidenceButton = detail.getByRole("button", { name: "Xem ảnh 2" });
  await evidenceButton.click();
  const evidenceDialog = page.getByRole("dialog", { name: "Ảnh minh chứng" });
  await expect(evidenceDialog.getByRole("img", { name: "sau.png" })).toBeVisible();
  await expect(evidenceDialog.getByRole("button", { name: "Đóng" })).toHaveCount(0);
  await screenshot(page, name + "-08-kph-photo");
  await evidenceDialog.getByRole("button", { name: "Về phiếu" }).click();
  await expect(evidenceButton).toBeFocused();
  await expect(detail.getByRole("button", { name: "Duyệt", exact: true })).toBeInViewport({ ratio: 1 });
  if (name === "mobile") {
    await page.setViewportSize({ width: 320, height: 640 });
    await fits(page);
    await expect(detail.getByRole("button", { name: "Duyệt", exact: true })).toBeInViewport({ ratio: 1 });
    await page.setViewportSize(screenSizes.mobile);
  }
  await screenshot(page, name + "-11-kph-before-approval");
  const approvalAnchors = await positions(page, ["dialog[open]", "dialog[open] .record-identity", "dialog[open] .modal-actions"]);
  await detail.getByRole("button", { name: "Duyệt", exact: true }).click();
  await expect(detail.getByText("Đã duyệt phiếu.")).toBeFocused();
  await aligned(page, approvalAnchors, "Xác nhận duyệt");
  await screenshot(page, name + "-12-kph-approved");
  await page.keyboard.press("Escape");
  await expect(newRow).toBeFocused();

  if (name === "mobile") {
    await page.getByRole("button", { name: "Chọn", exact: true }).click();
    await page.getByRole("checkbox", { name: /^Chọn Bột mẫu nhập tay/ }).check();
    const exportButton = page.getByRole("button", { name: "Xuất Excel" });
    await expect(exportButton).toBeInViewport({ ratio: 1 });
    await exportButton.click();
    const confirm = page.getByRole("dialog", { name: "Xuất Excel" });
    await expect(confirm.getByText("1 phiếu TPCN đủ điều kiện xuất.")).toBeVisible();
    await expect(confirm.getByText(/sẽ được bỏ qua/)).toHaveCount(0);
    await screenshot(page, name + "-10-kph-export");
    const book = await downloadSelected(page, confirm);
    const sheet = book.getWorksheet("Thực phẩm khô & khác");
    assert.ok(sheet);
    assert.equal(sheet.rowCount, 9);
    assert.equal(sheet.getCell("C9").value, "000000004209");
    assert.equal(sheet.getCell("D9").value, "Bột mẫu nhập tay");
    assert.equal(sheet.getCell("F9").value, "kg");
    assert.equal(sheet.getCell("G9").value, 0.25);
    assert.equal(sheet.getCell("R9").value, "Cửa hàng trưởng mẫu");
    assert.match(String(sheet.getCell("H9").value), /Giữ nguyên ghi chú/);
    const images = sheet.getImages();
    assert.deepEqual(images.map(image => image.range.tl.nativeCol), [14, 15]);
    assert.deepEqual(images.map(image => Buffer.from(book.getImage(image.imageId).buffer)), [photos[0].buffer, photos[2].buffer]);
    await expect(page.getByText("Đã xuất 1 phiếu.", { exact: true })).toBeVisible();
    await expect(exportButton).toBeFocused();
  }
}

async function historyAndExcel(page, name) {
  await page.goto(url + "#history");
  await page.reload();
  await page.getByLabel("Vai trò mẫu").selectOption("manager");
  const commands = await positions(page, [".history-command-bar", "#history-filter"]);
  await page.getByRole("button", { name: "Lọc", exact: true }).click();
  await aligned(page, commands, "Mở bộ lọc lịch sử");
  const filter = page.getByRole("dialog", { name: "Lọc và sắp xếp" });
  await filter.getByRole("textbox", { name: "Từ ngày", exact: true }).fill("31/02/2026");
  await filter.getByRole("button", { name: "Áp dụng" }).click();
  await expect(filter.getByText("Nhập ngày hợp lệ theo dd/mm/yyyy.")).toBeVisible();
  await filter.getByRole("textbox", { name: "Từ ngày", exact: true }).fill("06/12/2026");
  await filter.getByRole("textbox", { name: "Đến ngày", exact: true }).fill("05/12/2026");
  await filter.getByRole("button", { name: "Áp dụng" }).click();
  await expect(filter.getByText("Ngày kết thúc phải từ ngày bắt đầu trở đi.")).toBeVisible();
  await filter.getByRole("button", { name: "Hôm nay" }).click();
  await filter.getByRole("button", { name: "Áp dụng" }).click();
  await expect(page.getByText("25 / 27 phiếu")).toBeVisible();
  await aligned(page, commands, "Kích hoạt dấu lọc");
  const rows = await positions(page, [".record-day", ".record-row", ".record-open .row-main", ".record-open .row-side", "#history-filter"]);
  await page.getByRole("button", { name: "Chọn", exact: true }).click();
  await aligned(page, rows, "Mở chế độ chọn lịch sử");
  const selectionBar = await positions(page, [".history-selection"]);
  await page.getByRole("checkbox", { name: "Chọn 25 phiếu đã tải" }).check();
  await expect(page.getByText("Đã chọn 25 phiếu")).toBeVisible();
  await page.getByRole("checkbox", { name: "Chọn 25 phiếu đã tải" }).uncheck();
  await aligned(page, rows, "Chọn và bỏ tập phiếu đã tải");
  await aligned(page, selectionBar, "Thanh thao tác khi thay đổi số đã chọn");
  const one = page.getByRole("checkbox", { name: /^Chọn Bột ngũ cốc/ }).first();
  await one.check();
  await expect(page.getByText("Đã chọn 1 phiếu")).toBeVisible();
  await aligned(page, rows, "Đánh dấu một dòng");
  if (name === "mobile") {
    const typeBox = await page.getByRole("radio", { name: /^TPCN/ }).boundingBox();
    const filterBox = await page.getByRole("button", { name: "Lọc, đang áp dụng" }).boundingBox();
    assert.ok(Math.abs(typeBox.y + typeBox.height / 2 - filterBox.y - filterBox.height / 2) <= 5);
  }
  await expect(page.locator('button[id^="history-TPCN-"]').first()).not.toContainText(/\d{2}\/\d{2}\/\d{4}/);
  await fits(page);
  await screenshot(page, name + "-03-history-selection");

  const day = page.getByRole("checkbox", { name: /^Chọn cả ngày · 27 phiếu/ });
  await day.check();
  await expect(page.getByText("Đã chọn 27 phiếu")).toBeVisible();
  await expect(page.getByText("· 2 chưa hiển thị")).toBeVisible();
  const group = page.getByRole("button", { name: /^\d\d\/\d\d\/\d{4}$/ });
  await group.click();
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await expect(day).toBeChecked();
  await group.click();
  await page.getByRole("checkbox", { name: "Nhóm theo ngày" }).uncheck();
  await expect(page.locator('button[id^="history-TPCN-"]').first()).toContainText(/\d{2}\/\d{2}\/\d{4}/);
  await expect(page.getByText("Đã chọn 27 phiếu")).toBeVisible();
  await page.getByRole("button", { name: "Hiển thị thêm" }).click();
  await expect(page.getByText("27 / 27 phiếu")).toBeVisible();
  await expect(page.locator('button[id^="history-TPCN-"]').nth(25)).toBeFocused();
  await expect(page.getByText("· 2 chưa hiển thị")).toHaveCount(0);

  if (name === "desktop") {
    await page.getByRole("button", { name: "Xuất Excel" }).click();
    const confirm = page.getByRole("dialog", { name: "Xuất Excel" });
    await expect(confirm.getByText("9 phiếu TPCN đủ điều kiện xuất.")).toBeVisible();
    await expect(confirm.getByText(/^18 phiếu/)).toBeVisible();
    const book = await downloadSelected(page, confirm);
    const sheet = book.getWorksheet("Thực phẩm khô & khác");
    assert.ok(sheet);
    assert.equal(sheet.rowCount, 17);
    assert.match(String(sheet.getCell("R9").value), /Cửa hàng trưởng/);
    assert.equal(sheet.getCell("C9").value, "000042");
    assert.match(String(sheet.getCell("H9").value), /Đã tách khỏi khu bán hàng/);
    assert.equal(sheet.getImages().length, 9);
    assert.equal(sheet.getImages()[0].range.tl.nativeCol, 14);
    await expect(page.getByText("Đã xuất 9 phiếu. Bỏ qua 18 phiếu.")).toBeVisible();
  }

  await page.getByRole("radio", { name: /^TPTS/ }).check();
  await expect(page.getByText("Đã chọn 0 phiếu")).toBeVisible();
  for (const role of ["region", "chain", "employee"]) {
    await page.getByLabel("Vai trò mẫu").selectOption(role);
    await page.getByRole("button", { name: "Chọn", exact: true }).click();
    await expect(page.getByRole("button", { name: "Xuất Excel" })).toHaveCount(role === "employee" ? 0 : 1);
    await page.getByRole("button", { name: "Xong", exact: true }).click();
    const pendingRow = page.locator('button[id^="history-TPTS-"]').nth(1);
    await pendingRow.click();
    const detail = page.getByRole("dialog");
    await expect(detail.getByText("Chờ duyệt", { exact: true })).toBeVisible();
    await expect(detail.getByRole("button", { name: "Duyệt", exact: true })).toHaveCount(0);
    await detail.getByRole("button", { name: "Đóng" }).click();
    await expect(pendingRow).toBeFocused();
  }
  await page.getByLabel("Vai trò mẫu").selectOption("manager");
  await page.getByRole("button", { name: "Lọc, đang áp dụng" }).click();
  await filter.getByRole("combobox", { name: "Kết quả duyệt" }).selectOption("PENDING");
  await filter.getByRole("combobox", { name: "Sắp xếp theo" }).selectOption("quantity");
  await filter.getByRole("combobox", { name: "Thứ tự" }).selectOption("asc");
  await filter.getByRole("button", { name: "Áp dụng" }).click();
  const pendingRows = page.locator('button[id^="history-TPTS-"]');
  await expect(pendingRows).toHaveCount(2);
  await expect(pendingRows.first()).toContainText("0,25 kg");
  await pendingRows.first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Không duyệt" }).click();
  await expect(page.getByText("Đã ghi nhận không duyệt.")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Đóng" }).click();
  await expect(pendingRows).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Lọc, đang áp dụng" })).toBeFocused();
}

async function readDate(page, name) {
  await page.goto(url);
  await page.getByRole("link", { name: /^Theo dõi lô DATE/ }).click();
  const nav = page.getByRole("navigation", { name: "Các màn DATE" });
  const tracking = nav.getByRole("link", { name: "Lô theo dõi" });
  const attentionLink = nav.getByRole("link", { name: "Cần chú ý" });
  const reportsLink = nav.getByRole("link", { name: "Báo cáo kỳ" });
  await expect(tracking).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("img", { name: "Co.op Food", exact: true })).toHaveAttribute("src", /coopfood-logo-light\.png$/);
  await expect(page.getByText("6 lô · Mốc mẫu 05/12/2026")).toBeVisible();
  await expect(page.getByRole("button", { name: /Bột mì đa dụng/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /đã xử lý hết/i })).toHaveCount(0);
  await fits(page);
  await screenshot(page, name + "-date-01-lots");
  const rice = page.getByRole("button", { name: /Gạo lứt đóng gói/ });
  await rice.click();
  const riceDetail = page.getByRole("dialog", { name: "Gạo lứt đóng gói" });
  await expect(riceDetail.getByText("Còn hạn", { exact: true })).toBeVisible();
  await expect(riceDetail.getByText("24/12/2026", { exact: true })).toBeVisible();
  await riceDetail.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(rice).toBeFocused();

  const trackRow = page.getByRole("button", { name: /Bột ngũ cốc/ });
  await expect(trackRow).toContainText("Lô 000007");
  await expect(trackRow).not.toContainText("SKU");
  await trackRow.click();
  let detail = page.getByRole("dialog", { name: "Bột ngũ cốc" });
  await expect(detail.getByText("000042", { exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(trackRow).toBeFocused();

  await attentionLink.click();
  await expect(attentionLink).toHaveAttribute("aria-current", "page");
  await fits(page);
  await screenshot(page, name + "-date-02-attention");
  const attention = page.getByRole("button", { name: /^Cảnh báo 1$/ });
  await attention.focus();
  await attention.press("Space");
  await expect(attention).toHaveAttribute("aria-expanded", "false");
  const due = page.getByRole("button", { name: /Đậu xanh cà vỏ/ });
  await expect(due).toHaveCount(1);
  await expect(due).toContainText("Báo lại 05/12/2026");
  await expect(due).toContainText("Hết HSD");
  await expect(page.getByRole("button", { name: /Bột mì đa dụng|đã xử lý hết/i })).toHaveCount(0);
  const row = page.getByRole("button", { name: /Bột ngũ cốc/ });
  await expect(row).not.toContainText("Hết HSD");
  const lotAnchors = await positions(page, [".date-navigation", ".attention-list", "button[id^='attention-']"]);
  await row.click();
  detail = page.getByRole("dialog", { name: "Bột ngũ cốc" });
  for (const value of ["04/12/2026", "0,25 kg", "Hết HSD", "000042", "000007", "Thiếu NSX"]) {
    await expect(detail.getByText(value, { exact: true })).toBeVisible();
  }
  await expect(detail.getByRole("heading", { name: "Mốc theo dõi" })).toHaveCount(0);
  await aligned(page, lotAnchors, "Mở chi tiết lô");
  await fits(page);
  const box = await detail.boundingBox();
  const viewport = page.viewportSize();
  if (name === "mobile") assert.ok(box.y > 0 && Math.abs(box.y + box.height - viewport.height) <= 2);
  else assert.ok(Math.abs(box.x + box.width / 2 - viewport.width / 2) <= 2 && Math.abs(box.y + box.height / 2 - viewport.height / 2) <= 2);
  await screenshot(page, name + "-04-lot-detail");
  await page.goBack();
  await expect(row).toBeFocused();
  await expect(attention).toHaveAttribute("aria-expanded", "false");
  await page.goForward();
  await expect(detail).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();

  await reportsLink.click();
  await expect(reportsLink).toHaveAttribute("aria-current", "page");
  await fits(page);
  await screenshot(page, name + "-date-03-reports");
  const month = page.getByRole("button", { name: /^Tháng 11\/2026/ });
  const reportAnchors = await positions(page, [".date-navigation", "button[id^='reports-']"]);
  await month.click();
  await aligned(page, reportAnchors, "Mở báo cáo kỳ");
  const report = page.getByRole("dialog", { name: "Tháng 11/2026" });
  await expect(report.getByText("17/11/2026", { exact: true })).toBeVisible();
  await expect(report.getByText("0,37525 kg", { exact: true })).toHaveCount(2);
  await expect(report.getByText("Lô 000007")).toBeVisible();
  await expect(report.getByRole("button")).toHaveCount(1);
  await screenshot(page, name + "-05-report");
  await page.keyboard.press("Escape");
  await expect(month).toBeFocused();
  const week = page.getByRole("button", { name: /^Tuần 46\/2026/ });
  await week.click();
  await expect(page.getByRole("dialog").getByText("6 EA · 2,5 kg", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(week).toBeFocused();
  await page.goBack();
  await expect(reportsLink).toBeFocused();
  await expect(attention).toHaveAttribute("aria-expanded", "false");
  await tracking.click();
  await page.getByRole("link", { name: "Tra hạn lùi", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tra hạn lùi", exact: true })).toBeVisible();
}

async function dateBoundaries(page, name) {
  const nsx = page.getByRole("textbox", { name: "Ngày sản xuất (NSX)", exact: true });
  const hsd = page.getByRole("textbox", { name: "Hạn sử dụng (HSD)", exact: true });
  const result = page.getByRole("region", { name: "Kết quả" });
  const mode = page.getByRole("combobox", { name: "Cách tra" });
  const historyOpen = page.getByRole("button", { name: "Lịch sử tra", exact: true });
  const history = page.getByRole("dialog", { name: "Lịch sử tra trong phiên" });
  const shelfAnchors = await positions(page, ["#shelf-mode", "#shelf-result", ".shelf-result-heading button", ".result-value"]);
  await historyOpen.click();
  await expect(history.getByText("Chưa có lần tra nào trong phiên này.")).toBeVisible();
  await aligned(page, shelfAnchors, "Mở lịch sử tra trống");
  await page.keyboard.press("Escape");
  await expect(historyOpen).toBeFocused();
  await page.getByLabel("Chọn ngày sản xuất (nsx) trên lịch", { exact: true }).fill("2026-12-01");
  await expect(nsx).toHaveValue("01/12/2026");
  await hsd.fill("01/12/2026");
  await expect(page.getByText("HSD phải sau NSX.")).toBeVisible();
  await aligned(page, shelfAnchors, "Báo ngày không hợp lệ");
  await hsd.fill("");
  await hsd.pressSequentially("09122026");
  await expect(hsd).toHaveValue("09/12/2026");
  await expect(result.getByText("9 ngày", { exact: true })).toBeVisible();
  await expect(result.getByText("Không có mốc cảnh báo")).toBeVisible();
  await hsd.fill("10/12/2026");

  // Leave before the lookup debounce and change mode on return to prevent a second save.
  await page.locator("#header-home").evaluate(link => link.click());
  await expect(page.getByRole("heading", { name: "Vận hành cửa hàng" })).toBeVisible();
  await page.waitForTimeout(450);
  await page.goBack();
  await mode.selectOption("fromEnd");
  await aligned(page, shelfAnchors, "Chuyển chế độ sau khi lưu kết quả");
  await historyOpen.click();
  await screenshot(page, name + "-10-shelf-history");
  const tenDays = history.getByRole("listitem").filter({ hasText: "Hạn lùi 08/12/2026" }).filter({ hasText: "NSX và HSD" });
  await expect(tenDays).toHaveCount(1);
  await tenDays.getByRole("button", { name: "Tra lại" }).click();
  await expect(mode).toBeFocused();
  await expect(mode).toHaveValue("dates");
  await expect(hsd).toHaveValue("10/12/2026");
  await expect(result.getByText("10 ngày", { exact: true })).toBeVisible();
  await expect(result.getByText("06/12/2026", { exact: true })).toBeVisible();
  await expect(result.getByText("08/12/2026", { exact: true })).toBeVisible();
  await expect(result.getByText(/^(Còn \d+ ngày đến HSD|Quá HSD \d+ ngày|HSD hôm nay)$/)).toBeVisible();
  await aligned(page, shelfAnchors, "Có kết quả và lịch sử tra");
  await fits(page);
  await screenshot(page, name + "-06-shelf");

  await mode.selectOption("fromStart");
  await page.getByRole("textbox", { name: "Thời hạn" }).fill("10");
  await expect(result.getByText("10/12/2026", { exact: true })).toBeVisible();
  await aligned(page, shelfAnchors, "Đổi sang NSX và thời hạn");
  await historyOpen.click();
  await expect(history.getByText(/NSX và thời hạn · HSD 10\/12\/2026/)).toBeVisible();
  await tenDays.getByRole("button", { name: "Tra lại" }).click();
  await expect(mode).toHaveValue("dates");
  await expect(hsd).toHaveValue("10/12/2026");

  await mode.selectOption("fromEnd");
  await hsd.fill("31/03/2026");
  await page.getByRole("combobox", { name: "Đơn vị", exact: true }).selectOption("months");
  await page.getByRole("textbox", { name: "Thời hạn" }).fill("1");
  await expect(result.getByText("28/02/2026", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("link", { name: "Tra hạn lùi", exact: true })).toBeFocused();
}

(async () => {
  if (evidence) await mkdir(evidence, { recursive: true });
  const browser = await browserType.launch();
  try {
    for (const [name, viewport] of Object.entries(screenSizes)) {
      const page = await browser.newPage({
        viewport, isMobile: name === "mobile", hasTouch: name === "mobile",
        locale: "vi-VN", timezoneId: "Asia/Ho_Chi_Minh", reducedMotion: "reduce", acceptDownloads: true,
      });
      page.setDefaultTimeout(10000);
      const errors = [];
      const external = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("request", request => {
        const requested = new URL(request.url());
        if (["http:", "https:"].includes(requested.protocol) && requested.origin !== new URL(url).origin) external.push(request.url());
      });
      await homeAndForm(page, name);
      await kphDraft(page, name);
      await historyAndExcel(page, name);
      await readDate(page, name);
      await dateBoundaries(page, name);
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
      await page.close();
      console.log(engine + " " + name + ": PASS");
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

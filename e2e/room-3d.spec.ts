import { devices, expect, test, type Page } from "@playwright/test";
import { accessibilityProblems, loadingScreenShows, openRoom } from "./support";

test.describe.configure({ timeout: 120_000 });
// Smaller than a laptop screen: CI draws the room without a GPU, and fewer pixels mean more frames a second.
test.use({ viewport: { width: 960, height: 540 } });

test("a QR link opens the 3D room in front of that work, seen through the eyes or from behind", async ({ page }) => {
  const errors = await openRoom(page, "?tranh=n6c2go");
  await expect(page.getByRole("heading", { name: "Go Beyond" })).toBeVisible();

  // The view from behind shows the visitor's own character; V or the button switches, and the choice is remembered.
  const behind = page.getByRole("button", { name: "Nhìn từ sau lưng" });
  await expect(behind).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("v");
  await expect(behind).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.getByText("Đang mở cửa phòng tranh…")).toHaveCount(0, { timeout: 90_000 });
  await expect(page.getByRole("button", { name: "Nhìn từ sau lưng" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Nhìn từ sau lưng" }).click();
  await expect(page.getByRole("button", { name: "Nhìn từ sau lưng" })).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});

test("the exhibition map shows where you are and takes you to another section", async ({ page }) => {
  const errors = await openRoom(page);
  await page.getByRole("button", { name: /Mở sơ đồ triển lãm/ }).click();
  const map = page.getByRole("dialog", { name: "Sơ đồ triển lãm" });
  await expect(map).toBeVisible();
  await expect(map.getByText("Bạn ở đây")).toBeVisible();
  // The room's controls and the map dialog, as a screen reader or a keyboard meets them.
  expect(await accessibilityProblems(page)).toEqual([]);

  await map.getByRole("button", { name: /Khu Game/ }).click();
  await expect(map).toHaveCount(0);
  const rooms = page.locator("select");
  await expect(rooms).toHaveValue("game");
  // The new room's paintings load behind it, each appearing when it arrives: the loading screen never comes back.
  await page.waitForTimeout(2000);
  expect(await loadingScreenShows(page)).toBe(1);

  // The M key opens it and Esc closes it again.
  await page.keyboard.press("m");
  await expect(map).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(map).toHaveCount(0);

  expect(errors).toEqual([]);

  // Pictures that cannot load leave their frames empty; the room stays, instead of the site's error page. In a room
  // not fetched ahead (neither the first one nor the one after this).
  await page.route(/\/artworks\/tex\//, (route) => route.abort());
  await rooms.selectOption("anime");
  await expect.poll(() => errors.length, { timeout: 30_000 }).toBeGreaterThan(0);
  await expect(rooms).toHaveValue("anime");
  await expect(page.locator("canvas")).toBeVisible();
  expect(errors.filter((e) => !e.startsWith("Could not load /artworks/tex/"))).toEqual([]);
});

/** Two fingers moving apart (or together) from the middle of the screen, as raw touches. */
async function pinch(page: Page, from: number, to: number) {
  const cdp = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize()!;
  const at = (d: number) => [
    { x: width / 2 - d, y: height / 2, id: 1 },
    { x: width / 2 + d, y: height / 2, id: 2 },
  ];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(from) });
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(from + ((to - from) * i) / 12) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("zooms in with two fingers on a phone and the wheel on a computer, and back out", async ({ browser, page }) => {
  // Pixel 7 at 1× pixel density: the same screen and touch, a third of the pixels to draw.
  const phone = await browser.newPage({ ...devices["Pixel 7"], deviceScaleFactor: 1 });
  const errors = await openRoom(phone);
  const zoomOut = phone.getByRole("button", { name: "Thu nhỏ lại" });

  await pinch(phone, 30, 120);
  // The zoom eases in over a few frames: allow for a slow machine.
  await expect(zoomOut).toBeVisible({ timeout: 15_000 });
  // The fingers of a pinch are not a tap: no painting's panel opens.
  await expect(phone.locator("aside h2")).toHaveCount(0);
  await zoomOut.click();
  await expect(zoomOut).toHaveCount(0, { timeout: 15_000 });
  await pinch(phone, 30, 120);
  await pinch(phone, 120, 30);
  await expect(zoomOut).toHaveCount(0, { timeout: 15_000 });
  await phone.close();

  errors.push(...(await openRoom(page)));
  await page.mouse.move(480, 270);
  await page.mouse.wheel(0, -400);
  await expect(page.getByRole("button", { name: "Thu nhỏ lại" })).toBeVisible({ timeout: 15_000 });
  await page.mouse.wheel(0, 600);
  await expect(page.getByRole("button", { name: "Thu nhỏ lại" })).toHaveCount(0, { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("goes full screen and back, or covers the whole page where the browser cannot (iPhone)", async ({ page }) => {
  const errors = await openRoom(page);
  const isFullscreen = () => page.evaluate(() => document.fullscreenElement !== null);

  await page.getByRole("button", { name: "Xem toàn màn hình" }).click();
  await expect.poll(isFullscreen).toBe(true);
  await page.getByRole("button", { name: "Thoát toàn màn hình" }).click();
  await expect.poll(isFullscreen).toBe(false);

  // As on an iPhone: no full screen for a page, so the room covers the site header and the whole window.
  await page.evaluate(() => Object.defineProperty(document, "fullscreenEnabled", { value: false, configurable: true }));
  const banner = page.getByRole("banner");
  await page.keyboard.press("f");
  await expect(page.getByRole("button", { name: "Thoát toàn màn hình" })).toBeVisible();
  expect(await isFullscreen()).toBe(false);
  // The canvas follows its box a moment later.
  const canvasBox = () => page.locator("canvas").boundingBox();
  await expect.poll(canvasBox).toEqual({ x: 0, y: 0, width: 960, height: 540 });
  const headerCovered = await banner.evaluate((header) => {
    const { left, top, width, height } = header.getBoundingClientRect();
    return !header.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  expect(headerCovered).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Xem toàn màn hình" })).toBeVisible();
  await expect.poll(async () => (await canvasBox())!.y).toBeGreaterThan(50);
  expect(errors).toEqual([]);
});

import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import QRCode from "qrcode";

/** The catalog the site is built from, read directly so the tests follow the data instead of hard-coding it. */
const catalog: { artworks: { code: string; title: string; status: string }[] } = JSON.parse(
  readFileSync("src/lib/artworks/catalog.json", "utf8"),
);
const shown = catalog.artworks.filter((a) => a.status === "approved");
const hidden = catalog.artworks.find((a) => a.status === "hidden" || a.status === "removed");

test("home → exhibition → filter by section → open a work", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Xem tất cả tác phẩm" }).click();
  await expect(page).toHaveURL(/\/gallery$/);
  await expect(page.getByRole("heading", { level: 1, name: "Triển lãm" })).toBeVisible();

  await page.getByRole("navigation", { name: "Lọc theo thể loại" }).getByRole("link", { name: "Game" }).click();
  await expect(page).toHaveURL(/theme=game/);

  const card = page.locator('main a[href^="/artworks/"]').first();
  const href = await card.getAttribute("href");
  await card.click();
  await expect(page).toHaveURL(href!);
  const title = catalog.artworks.find((a) => href!.endsWith(a.code))!.title;
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText(/Tranh số \d+\/\d+/)).toBeVisible();
});

test("scanning a work's QR code opens that work", async ({ page, request, baseURL }) => {
  const work = shown[0];
  const res = await request.get(`/api/artworks/${work.code}/qr`);
  expect(res.ok()).toBe(true);
  // The QR library is deterministic: the same address gives the same code, so this checks what the code holds.
  const expected = `${baseURL}/artworks/${work.code}`;
  expect(await res.text()).toBe(await QRCode.toString(expected, { type: "svg", margin: 2, errorCorrectionLevel: "M" }));

  await page.goto(expected);
  await expect(page.getByRole("heading", { level: 1, name: work.title })).toBeVisible();
  await expect(page.getByRole("link", { name: /Xem trong phòng 3D/ })).toHaveAttribute(
    "href",
    `/gallery/3d?tranh=${work.code}`,
  );
});

test("a mistyped code is a real 404", async ({ page, request }) => {
  expect((await request.get("/artworks/zzzzzz")).status()).toBe(404);
  expect((await request.get("/api/artworks/zzzzzz/qr")).status()).toBe(404);
  await page.goto("/artworks/zzzzzz");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("a work taken off display shows a notice instead of the work", async ({ page }) => {
  test.skip(!hidden, "No hidden or removed work in catalog.json yet");
  await page.goto(`/artworks/${hidden!.code}`);
  await expect(page.getByRole("heading", { name: "Tác phẩm này hiện không được trưng bày" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Về khu triển lãm" })).toBeVisible();
});

test("the tour goes from the first stop to the last", async ({ page, isMobile }) => {
  await page.goto("/tour");
  await page.getByRole("link", { name: "Bắt đầu tour" }).click();
  await expect(page).toHaveURL(/\/tour\/1$/);

  const tourNav = page.getByRole("navigation", { name: "Điều hướng tour" });
  const next = tourNav.getByRole("link", { name: isMobile ? "Tiếp theo" : "Tranh tiếp theo" });
  let step = 1;
  while (await next.isVisible()) {
    await next.click();
    step++;
    await expect(page).toHaveURL(new RegExp(`/tour/${step}$`));
  }
  expect(step).toBeGreaterThan(1);
  await tourNav.getByRole("link", { name: /Kết thúc tour/ }).click();
  await expect(page).toHaveURL(/\/gallery$/);
});

test("link previews use a JPG that social apps can show", async ({ page }) => {
  const work = shown[0];
  await page.goto(`/artworks/${work.code}`);
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(image).toMatch(new RegExp(`/artworks/share/${work.code}\\.jpg$`));
  const res = await page.request.get(new URL(image!).pathname);
  expect(res.headers()["content-type"]).toBe("image/jpeg");
});

test("robots.txt and sitemap.xml list the public pages", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /labels");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const a of shown) expect(sitemap).toContain(`/artworks/${a.code}</loc>`);
});

import { expect, test } from "@playwright/test";
import { works } from "./support";

const hidden = works.find((a) => a.status === "hidden" || a.status === "removed");

test("a mistyped code is a real 404, the very first time it is asked for", async ({ page, request }) => {
  // A code the server has never seen: the first answer is the one that used to come back 200 (src/proxy.ts).
  const code = `z${Date.now().toString(36).slice(-5)}`;
  expect((await request.get(`/artworks/${code}`)).status()).toBe(404);
  expect((await request.get(`/api/artworks/${code}/qr`)).status()).toBe(404);
  expect((await request.get("/tour/999")).status()).toBe(404);
  await page.goto(`/artworks/${code}`);
  await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang này" })).toBeVisible();
});

test("a work taken off display shows a notice instead of the work", async ({ page }) => {
  // Replaced by P3.10 (an admin hides a work, its old link shows the notice), which makes its own hidden work.
  test.skip(!hidden, "no hidden or removed work in catalog.json (until P3.10)");
  await page.goto(`/artworks/${hidden!.code}`);
  await expect(page.getByRole("heading", { name: "Tác phẩm này hiện không được trưng bày" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Về khu triển lãm" })).toBeVisible();
});

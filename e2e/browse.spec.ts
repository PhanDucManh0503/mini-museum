import { expect, test } from "@playwright/test";
import { works } from "./support";

test("home → exhibition → filter by section → open a work", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Xem tất cả tác phẩm" }).click();
  await expect(page).toHaveURL(/\/gallery$/);
  await expect(page.getByRole("heading", { level: 1, name: "Triển lãm" })).toBeVisible();

  await page.getByRole("navigation", { name: "Lọc theo thể loại" }).getByRole("link", { name: "Game" }).click();
  await expect(page).toHaveURL(/theme=game/);

  const card = page.locator('main a[href^="/artworks/"]').first();
  const href = (await card.getAttribute("href"))!;
  await card.click();
  await expect(page).toHaveURL(href);
  const title = works.find((a) => href.endsWith(a.code))!.title;
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText(/Tranh số \d+\/\d+/)).toBeVisible();

  // The picture itself loads, full size and as a thumbnail (src/proxy.ts sits on the same /artworks/ paths).
  const picture = page.getByRole("img", { name: title }).first();
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  const work = works.find((a) => href.endsWith(a.code))!;
  expect((await page.request.get(work.imageUrl)).status()).toBe(200);
});

import { expect, test } from "@playwright/test";
import { sections, works } from "./support";

test("home → exhibition → filter by section → open a work", async ({ page }) => {
  // A section admins wrote an intro for (DB.12): its card on the home page shows the intro and its picture.
  const section = sections.find((s) => s.intro)!;
  await page.goto("/");
  const sectionCard = page
    .getByRole("region", { name: "Các khu trưng bày" })
    .getByRole("link", { name: new RegExp(`^${section.label}`) });
  await sectionCard.scrollIntoViewIfNeeded();
  await expect(sectionCard.getByText(section.intro!)).toBeVisible();
  const cover = sectionCard.locator("img");
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeTruthy();

  await page.getByRole("link", { name: "Xem tất cả tác phẩm" }).click();
  await expect(page).toHaveURL(/\/gallery$/);
  await expect(page.getByRole("heading", { level: 1, name: "Triển lãm" })).toBeVisible();

  const filters = page.getByRole("navigation", { name: "Lọc theo thể loại" });
  await filters.getByRole("link", { name: section.label, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`theme=${section.id}`));
  await expect(page.getByRole("region", { name: `Khu ${section.label}` }).getByText(section.intro!)).toBeVisible();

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

  // Without embeddings (no Supabase here, P4.8) the works below are from the same section.
  const more = page.getByRole("region", { name: `Cùng khu ${section.label}` });
  await expect(more.locator('a[href^="/artworks/"]')).not.toHaveCount(0);
});

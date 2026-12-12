import { expect, test } from "@playwright/test";
import { shown } from "./support";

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

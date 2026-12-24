import { expect, test } from "@playwright/test";
import { works } from "./support";

test("switches the interface to English and back, and the device remembers the choice", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("/");
  // innerText: the page holds both languages and shows one; textContent would read both.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Những bức tranh của học sinh, trưng bày mọi lúc, mọi nơi", {
    useInnerText: true,
  });
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Students' drawings, on show anytime, anywhere", {
    useInnerText: true,
  });
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("link", { name: "Exhibition" }).click();
  await expect(page).toHaveTitle("Exhibition · Mini Museum");

  // English words find works too: the section's English name, which no title holds.
  await page.goto("/gallery?q=portraits");
  await expect(page.locator('main a[href^="/artworks/"]')).not.toHaveCount(0);

  // On the next visit the page is English from its first paint. Works keep their titles; a description is in
  // English where it has been translated (this one has).
  const work = works.find((a) => a.code === "n6c2go")!;
  await page.goto(`/artworks/${work.code}`);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en");
  await expect(page.getByRole("heading", { level: 1, name: work.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Look closer" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nhìn kỹ hơn" })).toHaveCount(0);
  await expect(page.getByText(work.descriptionEn!)).toBeVisible();
  await expect(page.getByText(work.description!)).toBeHidden();
  await expect(page.getByRole("definition").getByText("Anonymous")).toBeVisible();

  // The header fits the narrowest phones: nothing pushes the page sideways.
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByRole("button", { name: "Chuyển sang tiếng Việt" }).click();
  await expect(page.getByRole("heading", { name: "Nhìn kỹ hơn" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Nhìn kỹ hơn" })).toBeVisible();
  expect(errors).toEqual([]);
});

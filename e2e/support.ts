import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

type CatalogWork = {
  code: string;
  title: string;
  status: string;
  imageUrl: string;
  description?: string;
  descriptionEn?: string;
};

type CatalogSection = { id: string; label: string; en: string; intro?: string; introEn?: string };

/** The sample exhibition the site shows without Supabase (and, imported, with it), read directly so tests follow
 * the data instead of hard-coding it. */
const catalog: { sections: CatalogSection[]; artworks: CatalogWork[] } = JSON.parse(
  readFileSync("src/lib/artworks/sample.json", "utf8"),
);
export const sections = catalog.sections;
export const works = catalog.artworks;
export const shown = works.filter((a) => a.status === "approved");

const LOADING = "Đang mở cửa phòng tranh";

/**
 * Opens the 3D room and waits until it has loaded, with the help panel closed. Returns the page errors seen, which
 * a test should expect to be empty at its end. Also counts how often the loading screen appears (loadingScreenShows).
 */
export async function openRoom(page: Page, query = ""): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((text) => {
    const w = window as unknown as { loadingShows: number };
    w.loadingShows = 0;
    let shown = false;
    new MutationObserver(() => {
      const now = document.body?.innerText.includes(text) ?? false;
      if (now && !shown) w.loadingShows++;
      shown = now;
    }).observe(document, { subtree: true, childList: true, characterData: true });
  }, LOADING);
  await page.goto(`/gallery/3d${query}`);
  await expect(page.getByText(LOADING)).toHaveCount(0, { timeout: 90_000 });
  const help = page.getByRole("button", { name: "Cách tham quan" });
  if ((await help.getAttribute("aria-expanded")) === "true") await help.click();
  return errors;
}

/** How many times the 3D room's loading screen has appeared since openRoom: once, if nothing ever covered the room again. */
export function loadingScreenShows(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { loadingShows: number }).loadingShows);
}

/**
 * The WCAG 2.0–2.2 level A and AA problems that axe finds on the page as it is now, one line each ("rule: element"),
 * so a failing test names them. Colour contrast over the 3D room cannot be measured (the scene moves): its panels were
 * checked by hand against black, the worst case (docs/PLAN.md, X2).
 */
export async function accessibilityProblems(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`));
}

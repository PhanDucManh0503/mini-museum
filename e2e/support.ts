import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

type CatalogWork = { code: string; title: string; status: string; imageUrl: string };

/** The catalog the site is built from, read directly so tests follow the data instead of hard-coding it. */
const catalog: { artworks: CatalogWork[] } = JSON.parse(readFileSync("src/lib/artworks/catalog.json", "utf8"));
export const works = catalog.artworks;
export const shown = works.filter((a) => a.status === "approved");

/**
 * Opens the 3D room and waits until it has loaded, with the help panel closed. Returns the page errors seen, which
 * a test should expect to be empty at its end.
 */
export async function openRoom(page: Page, query = ""): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/gallery/3d${query}`);
  await expect(page.getByText("Đang mở cửa phòng tranh")).toHaveCount(0, { timeout: 90_000 });
  const help = page.getByRole("button", { name: "Cách tham quan" });
  if ((await help.getAttribute("aria-expanded")) === "true") await help.click();
  return errors;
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

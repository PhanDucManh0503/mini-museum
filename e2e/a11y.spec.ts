import { expect, test } from "@playwright/test";
import { accessibilityProblems, shown } from "./support";

// The pages visitors open most, and the 404 page. /rules joins once its table of contents has links big enough to tap
// on a phone (P2.2).
const pages = ["/", "/gallery", `/artworks/${shown[0].code}`, "/tour", "/tour/1", "/login", "/tour/999"];

test("the main pages have no accessibility problems that a machine can find (WCAG 2.2 AA)", async ({ page }) => {
  for (const path of pages) {
    await page.goto(path);
    expect(await accessibilityProblems(page), path).toEqual([]);
  }
});

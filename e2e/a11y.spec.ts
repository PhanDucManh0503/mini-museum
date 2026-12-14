import { expect, test } from "@playwright/test";
import { accessibilityProblems, shown } from "./support";

// The pages visitors open most, the rules, and the 404 page.
const pages = ["/", "/gallery", `/artworks/${shown[0].code}`, "/tour", "/tour/1", "/login", "/rules", "/tour/999"];

test("the main pages have no accessibility problems that a machine can find (WCAG 2.2 AA)", async ({ page }) => {
  // Eight pages in one test: on a cold dev server each compiles on first visit, which takes longer than the default 30s.
  test.setTimeout(90_000);
  for (const path of pages) {
    await page.goto(path);
    expect(await accessibilityProblems(page), path).toEqual([]);
  }
});

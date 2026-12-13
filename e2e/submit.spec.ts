import { expect, test } from "@playwright/test";

// Posting and seeing one's works need a confirmed Google account, which CI does not have: the signed-in steps are
// checked by hand (docs/PLAN.md P2.4, P2.5), and P2.10 adds the full flow. What a visitor can reach is checked here.

test("posting a drawing asks a visitor to sign in first, and comes back after", async ({ page }) => {
  await page.goto("/account/artworks/new");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fartworks%2Fnew$/);
  await expect(page.getByRole("heading", { level: 1, name: "Đăng nhập" })).toBeVisible();
});

test("a visitor's own works page asks them to sign in first", async ({ page }) => {
  await page.goto("/account/artworks");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fartworks$/);
});

import { expect, test } from "@playwright/test";

// Posting and seeing one's works need a confirmed Google account, which CI does not have: the signed-in steps are
// checked by hand (docs/PLAN.md P2.4–P2.6), and P2.10 adds the full flow. What a visitor can reach is checked here.

test("posting a drawing asks a visitor to sign in first, and comes back after", async ({ page }) => {
  await page.goto("/account/artworks/new");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fartworks%2Fnew$/);
  await expect(page.getByRole("heading", { level: 1, name: "Đăng nhập" })).toBeVisible();
});

test("own works and their edit pages ask a visitor to sign in; an edit page for a non-code is a 404", async ({
  page,
  request,
}) => {
  await page.goto("/account/artworks");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fartworks$/);
  await page.goto("/account/artworks/abc123/edit");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fartworks%2Fabc123%2Fedit$/);
  expect((await request.get("/account/artworks/NOT-A-CODE/edit")).status()).toBe(404);
});

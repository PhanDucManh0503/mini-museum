import { expect, test } from "@playwright/test";

// Signed-in steps (editing, a teacher approving) need a Google account, which CI does not have: they are checked by
// hand (docs/PLAN.md P2.3). What a visitor can reach is checked here.

test("a profile code that does not exist, or is not a code, is a real 404", async ({ page, request }) => {
  // Unconfirmed and locked accounts answer the same way (get_public_profile only returns active ones).
  const code = `z${Date.now().toString(36).slice(-5)}`;
  expect((await request.get(`/artists/${code}`)).status()).toBe(404);
  expect((await request.get("/artists/NOT-A-CODE")).status()).toBe(404);
  await page.goto(`/artists/${code}`);
  await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang này" })).toBeVisible();
});

test("editing a profile asks a visitor to sign in first, and comes back after", async ({ page }) => {
  await page.goto("/account/profile");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fprofile$/);
  await expect(page.getByRole("heading", { level: 1, name: "Đăng nhập" })).toBeVisible();
});

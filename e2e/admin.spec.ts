import { expect, test } from "@playwright/test";

// Reviewing needs an admin account, which CI does not have: the signed-in steps are checked by hand and by the unit
// tests of src/lib/admin (P3.10 adds the full flow). What anyone else can reach is checked here.

test("the admin area asks a visitor to sign in first, and comes back after", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Đăng nhập" })).toBeVisible();
});

test("the other admin pages, the AI check and the export are behind the same sign-in", async ({ page }) => {
  const check = await page.request.post("/api/admin/ai-check", {
    data: { artworkId: "10000000-0000-4000-8000-000000000001" },
  });
  expect(check.status()).toBe(404);
  expect((await page.request.get("/api/admin/stats-xlsx")).status()).toBe(404);
  await page.goto("/admin/stats");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fstats$/);
  await page.goto("/admin/artworks?trang_thai=hidden");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fartworks$/);
  await page.goto("/admin/accounts?xem=tat-ca");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Faccounts$/);
  await page.goto("/admin/tour");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Ftour$/);
  await page.goto("/admin/narration?ma=abc123");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fnarration$/);
  await page.goto("/admin/assistant");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fassistant$/);
  await page.goto("/admin/labels");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Flabels$/);
  await page.goto("/admin/reports");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Freports$/);
});

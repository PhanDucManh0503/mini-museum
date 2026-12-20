import { expect, test, type Page } from "@playwright/test";
import { secretClient, signedInAccount } from "./supabase";

// An admin's session ends after 2 hours without use (P3.15, src/lib/auth/admin-session.ts): opening an admin page or
// pressing a button then signs them out and asks them to sign in again. Runs only against a local Supabase
// (E2E_SUPABASE=1): never the hosted project.

const SEEN = "mm-admin-seen";
const THREE_HOURS = 3 * 60 * 60 * 1000;

/**
 * Moves the admin's last use three hours back, as if they had left the page open. Waits first for the page's own
 * requests (the menu's links are fetched ahead): each is a use, and one still on its way would note it again.
 */
async function leaveForThreeHours(page: Page) {
  await page.waitForLoadState("networkidle");
  const context = page.context();
  const seen = (await context.cookies()).find((c) => c.name === SEEN);
  expect(seen, "an admin page notes its use").toBeDefined();
  const [session] = seen!.value.split(".");
  await context.addCookies([{ ...seen!, value: `${session}.${Date.now() - THREE_HOURS}` }]);
}

/** The daily limit back as it was, if the save got through after all. */
test.afterEach(async () => {
  await secretClient().from("site_settings").update({ submissions_per_day: 10 }).eq("id", true);
});

test("an admin away for hours is signed out: on opening a page, and on pressing save", async ({
  page,
  context,
  baseURL,
}) => {
  const db = secretClient();
  const signIn = async () =>
    context.addCookies((await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Vắng" })).cookies);

  // In use: the page opens. Away three hours: the next page asks to sign in again, then comes back to it.
  await signIn();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Tổng quan" })).toBeVisible();
  await leaveForThreeHours(page);
  await page.goto("/admin/review");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Freview&error=expired$/);
  await expect(page.getByRole("alert").filter({ hasText: "Phiên quản trị đã hết hạn" })).toBeVisible();
  // Signed out for real: the admin area asks to sign in again.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);

  // A page left open, then a button: the save is refused and the admin signs in again, back to that page.
  await context.clearCookies();
  await signIn();
  await page.goto("/admin/settings");
  await page.getByLabel("Số tranh mỗi học sinh gửi được trong 24 giờ").fill("11");
  await leaveForThreeHours(page);
  await page.getByRole("button", { name: "Lưu cài đặt" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fsettings&error=expired$/);
  const settings = await db.from("site_settings").select("submissions_per_day").single();
  expect(settings.data).toEqual({ submissions_per_day: 10 });
});

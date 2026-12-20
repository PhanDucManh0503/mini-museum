import { expect, test, type Page } from "@playwright/test";
import { secretClient, signedInAccount } from "./supabase";

// Admins pause new works from /admin/settings (P3.14): students then see the notice instead of the posting form, until
// an admin opens it again. Runs only against a local Supabase (E2E_SUPABASE=1), in a CI step of its own after the other
// flows: closing the site would stop their students posting. Desktop only (flows.json), so no second run closes and
// opens it at the same time.

/** Open again even if the test stops halfway. */
test.afterEach(async () => {
  await secretClient().from("site_settings").update({ accepting: true, notice: null, notice_en: null }).eq("id", true);
});

/** Opens /admin/settings, changes it and saves. */
async function changeSettings(page: Page, change: () => Promise<void>) {
  await page.goto("/admin/settings");
  await change();
  await page.getByRole("button", { name: "Lưu cài đặt" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã lưu cài đặt." })).toBeVisible();
}

/** The posting page, read again until it shows the settings as they are now (the cache may lag a little). */
async function postingPage(page: Page, open: boolean, notice?: string) {
  await expect(async () => {
    await page.goto("/account/artworks/new");
    await expect(page.getByRole("heading", { level: 1, name: "Đăng tranh" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Gửi tranh" })).toHaveCount(open ? 1 : 0, { timeout: 1_000 });
    const status = page.getByRole("status").filter({ hasText: "tạm ngưng nhận tranh" });
    await expect(status).toHaveCount(open ? 0 : 1, { timeout: 1_000 });
    if (notice) await expect(status).toContainText(notice, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

test("an admin pauses new works with a notice: students see it instead of the form, until it opens again", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const db = secretClient();
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Thử" });
  await context.addCookies(admin.cookies);
  const notice = `Tạm nghỉ để treo tranh ${Math.random().toString(36).slice(2, 8)}.`;

  await changeSettings(page, async () => {
    await page.getByRole("checkbox", { name: "Nhận tranh và bản sửa" }).uncheck();
    await page.getByRole("textbox", { name: "Tiếng Việt" }).fill(notice);
  });
  const closed = await db.from("site_settings").select("accepting, notice, notice_en").single();
  expect(closed.data).toEqual({ accepting: false, notice, notice_en: null });

  // A student finds the notice and no form.
  const student = await browser.newContext();
  await student.addCookies((await signedInAccount(db, baseURL!)).cookies);
  const form = await student.newPage();
  await postingPage(form, false, notice);

  // Open again, notice cleared: the form is back.
  await changeSettings(page, async () => {
    await page.getByRole("checkbox", { name: "Nhận tranh và bản sửa" }).check();
    await page.getByRole("textbox", { name: "Tiếng Việt" }).fill("");
  });
  const open = await db.from("site_settings").select("accepting, notice").single();
  expect(open.data).toEqual({ accepting: true, notice: null });
  await postingPage(form, true);
  await student.close();

  // The change is in the history.
  const logged = await db.from("audit_log").select("note").eq("action", "save_settings").eq("actor_id", admin.id);
  expect(logged.data?.map((l) => l.note)).toEqual(["accepting,notice", "accepting,notice"]);
});

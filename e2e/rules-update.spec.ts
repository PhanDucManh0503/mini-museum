import { expect, test } from "@playwright/test";
import { RULES_VERSION } from "../src/lib/auth/rules";
import { secretClient, signedInAccount } from "./supabase";

// When the rules change (P2.2), a student who accepted an earlier version is asked to accept the new one before
// posting, editing or changing their profile; they come back to where they were. Runs only against a local Supabase
// (E2E_SUPABASE=1): never the hosted project.

test("a student who accepted older rules accepts the new ones before posting, then carries on", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const db = secretClient();
  const student = await signedInAccount(db, baseURL!);
  const old = await db.from("profiles").update({ rules_version: "2026-01-01-old" }).eq("id", student.id);
  if (old.error) throw old.error;
  await context.addCookies(student.cookies);

  // Their corner says so; posting asks first.
  await page.goto("/account");
  const notice = page.getByRole("status").filter({ hasText: "Quy định của Mini Museum vừa thay đổi" });
  await expect(notice).toBeVisible();
  await page.goto("/account/artworks/new");
  // The answer has started by the time the page knows, so the browser itself goes on: two pages to load, which took
  // over 5 seconds on a busy CI machine.
  await expect(page).toHaveURL(/\/rules\/accept\?next=%2Faccount%2Fartworks%2Fnew$/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Quy định đã thay đổi" })).toBeVisible();

  // Accepted: back to the form, the new version recorded and logged.
  await page.getByRole("checkbox", { name: /đồng ý với quy định mới/ }).check();
  await page.getByRole("button", { name: "Đồng ý và tiếp tục" }).click();
  await expect(page).toHaveURL(/\/account\/artworks\/new$/);
  await expect(page.getByRole("heading", { level: 1, name: "Đăng tranh" })).toBeVisible();
  const profile = await db.from("profiles").select("rules_version").eq("id", student.id).single();
  expect(profile.data).toEqual({ rules_version: RULES_VERSION });
  const logged = await db.from("audit_log").select("note").eq("action", "accept_rules").eq("actor_id", student.id);
  expect(logged.data).toEqual([{ note: RULES_VERSION }]);
  await expect(notice).toHaveCount(0);
});

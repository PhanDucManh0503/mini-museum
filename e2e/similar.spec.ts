import { expect, test } from "@playwright/test";
import { shown } from "./support";
import { secretClient, signedInAccount } from "./supabase";

// "Tranh tương tự" from embeddings (P4.8), with made-up ones. AI is off on the real site (P4.9); CI's
// Supabase job sets AI_ENABLED=1 and has no AI key, so nothing is sent. Who may be suggested (hidden works,
// locked accounts, another model) is checked in supabase/tests/rls.sql; without embeddings, in browse.spec.ts.

test("a work with an embedding shows the works nearest to it, nearest first", async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  test.setTimeout(90_000);
  // Three works per project; not the first or last two, which other flows report on and hide.
  const phone = testInfo.project.name === "phone";
  const [work, further, nearest] = shown.slice(phone ? 13 : 10);
  // Each project in its own two dimensions, so the other's works are never near.
  const vector = (x: number, y: number) => {
    const values = Array<number>(768).fill(0);
    [values[phone ? 2 : 0], values[phone ? 3 : 1]] = [x, y];
    return JSON.stringify(values);
  };
  const row = (code: string, embedding: string) => ({
    code,
    model: "e2e",
    source_hash: "0".repeat(64),
    embedding,
  });
  const db = secretClient();
  const saved = await db
    .from("artwork_embeddings")
    .upsert([row(work.code, vector(1, 0)), row(further.code, vector(0.6, 0.8)), row(nearest.code, vector(0.96, 0.28))]);
  expect(saved.error).toBeNull();

  // Pages keep their neighbours until something on show changes: an admin saves the work as it is.
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Duyệt" });
  await context.addCookies(admin.cookies);
  await page.goto(`/admin/artworks?q=${work.code}`);
  await page.locator("summary", { hasText: "Sửa thông tin" }).click();
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã lưu" })).toBeVisible({ timeout: 30_000 });
  await context.clearCookies();

  const similar = page.getByRole("region", { name: "Tranh tương tự" });
  await expect(async () => {
    await page.goto(`/artworks/${work.code}`);
    await expect(similar).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  const links = similar.locator('a[href^="/artworks/"]');
  await expect(links.nth(0)).toHaveAttribute("href", `/artworks/${nearest.code}`);
  await expect(links.nth(1)).toHaveAttribute("href", `/artworks/${further.code}`);
});

import { expect, test, type Page } from "@playwright/test";
import { works } from "./support";
import { secretClient, signedInAccount } from "./supabase";

// Admins manage the exhibition's sections (DB.11): a new section is at once a choice in the posting form; its works
// move to another section; an empty section is deleted. Runs only against a local Supabase (E2E_SUPABASE=1, started
// by CI's "Posting and reviewing with Supabase" job): never the hosted project.

/** The test's section and work, removed afterwards even if the test stops halfway. */
let made: { label: string; work?: string } | undefined;
test.afterEach(async () => {
  if (!made) return;
  const db = secretClient();
  if (made.work) await db.from("artworks").delete().eq("code", made.work);
  await db.from("themes").delete().eq("label", made.label);
  made = undefined;
});

/**
 * Adds a section named `label` on /admin/themes and saves. The phone run of this test may save its own section at
 * the same moment, making this save stale (the page says so): then it starts over on the new list.
 */
async function addSection(page: Page, label: string) {
  for (let attempt = 1; ; attempt++) {
    await page.goto("/admin/themes");
    await page.getByRole("button", { name: "Thêm khu" }).click();
    const row = page.getByRole("list", { name: "Các khu, theo thứ tự" }).getByRole("listitem").last();
    await row.getByLabel("Tên khu").fill(label);
    await row.getByLabel("Tên tiếng Anh").fill(`${label} EN`);
    await page.getByRole("button", { name: "Lưu các khu" }).click();
    const saved = page.getByRole("status").filter({ hasText: "Đã lưu các khu." });
    const stale = page.getByRole("alert").filter({ hasText: "vừa được người khác thay đổi" });
    await expect(saved.or(stale)).toBeVisible();
    if (await saved.isVisible()) return;
    if (attempt === 3) throw new Error("the sections kept changing under the test");
  }
}

test("an admin adds a section, which students can pick; moves its works to another, then deletes it", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const db = secretClient();
  const label = `Khu thử ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
  made = { label };
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Thử" });
  await context.addCookies(admin.cookies);

  await addSection(page, label);
  const section = await db.from("themes").select("id, letter, accepting").eq("label", label).single();
  if (section.error) throw section.error;
  expect(section.data).toMatchObject({ id: expect.stringMatching(/^khu-thu-/), accepting: true });

  // A student posting a work now finds it among the sections.
  const student = await browser.newContext();
  await student.addCookies((await signedInAccount(db, baseURL!)).cookies);
  const form = await student.newPage();
  await form.goto("/account/artworks/new");
  await expect(form.getByText(label, { exact: true })).toBeVisible();
  await student.close();

  // A work filed there, as a student's upload leaves it, moves to Anime.
  let code: string;
  do code = `s${Math.random().toString(36).slice(2, 7).padEnd(5, "0")}`;
  while (works.some((w) => w.code === code));
  const work = await db
    .from("artworks")
    .insert({ code, owner_id: admin.id, title: "Tranh chuyển khu", theme: section.data.id, status: "pending" });
  if (work.error) throw work.error;
  made.work = code;

  await page.reload();
  await page.getByLabel("Chuyển mọi tranh của khu").selectOption(section.data.id);
  await page.getByLabel("sang khu").selectOption("anime");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Chuyển tranh" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã chuyển 1 tranh sang khu mới." })).toBeVisible();
  const moved = await db.from("artworks").select("theme").eq("code", code).single();
  expect(moved.data?.theme).toBe("anime");

  // Empty now: deleted.
  await page.getByLabel("Xoá khu không còn tranh").selectOption(section.data.id);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Xoá khu" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã xoá khu." })).toBeVisible();
  await expect(page.getByRole("list", { name: "Các khu, theo thứ tự" })).not.toContainText(label);
  const left = await db.from("themes").select("id").eq("id", section.data.id);
  expect(left.data).toEqual([]);
});

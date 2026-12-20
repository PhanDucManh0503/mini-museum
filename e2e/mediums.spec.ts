import { expect, test, type Locator, type Page } from "@playwright/test";
import { secretClient, signedInAccount } from "./supabase";

// Admins manage the mediums (P3.14): a new medium is at once a choice in the posting form; once it stops taking new
// works the form no longer offers it; a medium no work uses can be deleted. Runs only against a local Supabase
// (E2E_SUPABASE=1, started by CI's "Posting and reviewing with Supabase" job): never the hosted project.

/** The test's medium, removed afterwards even if the test stops halfway. */
let made: string | undefined;
test.afterEach(async () => {
  if (!made) return;
  await secretClient().from("mediums").delete().eq("label", made);
  made = undefined;
});

const random = () => Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8);

/**
 * Opens /admin/mediums, makes a change to the list and saves. The phone run of this test may save or delete its own
 * medium at the same moment, making this save stale (the page says so): then it starts over on the new list.
 */
async function changeMediums(page: Page, change: (list: Locator) => Promise<void>) {
  for (let attempt = 1; ; attempt++) {
    await page.goto("/admin/mediums");
    await change(page.getByRole("list", { name: "Các chất liệu, theo thứ tự" }));
    await page.getByRole("button", { name: "Lưu các chất liệu" }).click();
    const saved = page.getByRole("status").filter({ hasText: "Đã lưu các chất liệu." });
    const stale = page.getByRole("alert").filter({ hasText: "vừa được người khác thay đổi" });
    await expect(saved.or(stale)).toBeVisible();
    if (await saved.isVisible()) return;
    if (attempt === 3) throw new Error("the mediums kept changing under the test");
  }
}

/** The posting form's medium choice ("Vẽ bằng (không bắt buộc)"). */
const mediumChoice = (page: Page) => page.getByRole("combobox", { name: /^Vẽ bằng/ });

/** The posting form's medium choice, read again until it shows the list as it is now (the cache may lag a little). */
async function postingFormOffers(page: Page, label: string, offered: boolean) {
  await expect(async () => {
    await page.goto("/account/artworks/new");
    const medium = mediumChoice(page);
    await expect(medium).toBeVisible();
    await expect(medium.locator("option", { hasText: label })).toHaveCount(offered ? 1 : 0, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

test("an admin adds a medium, students can pick it; closed, it leaves the form; unused, it is deleted", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const db = secretClient();
  const label = `Chất liệu thử ${random()}`;
  made = label;
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Thử" });
  await context.addCookies(admin.cookies);
  // The delete's confirmation, and leaving the page with changes not saved after a stale save.
  page.on("dialog", (dialog) => void dialog.accept());

  // A new medium: its id follows its name.
  await changeMediums(page, async (list) => {
    await page.getByRole("button", { name: "Thêm chất liệu" }).click();
    const row = list.getByRole("listitem").last();
    await row.getByLabel("Tên chất liệu").fill(label);
    await row.getByLabel("Tên tiếng Anh").fill("Test medium");
    await row.getByLabel("Gợi ý cho AI").fill("test strokes in an unusual medium");
  });
  const medium = await db.from("mediums").select("id, accepting, looking").eq("label", label).single();
  if (medium.error) throw medium.error;
  expect(medium.data).toEqual({ id: expect.stringMatching(/^chat-lieu-thu-/), accepting: true, looking: null });
  const id = medium.data.id;

  // A student posting a work finds it among the mediums and picks it.
  const student = await browser.newContext();
  await student.addCookies((await signedInAccount(db, baseURL!)).cookies);
  const form = await student.newPage();
  await postingFormOffers(form, label, true);
  // Picked but never sent: leaving the form is fine.
  form.on("dialog", (dialog) => void dialog.accept());
  await mediumChoice(form).selectOption({ label });
  await expect(mediumChoice(form)).toHaveValue(id);

  // No longer taking new works: the form leaves it out, the medium stays.
  await changeMediums(page, async (list) => {
    const row = list.getByRole("listitem").filter({ hasText: label });
    await row.getByLabel("Nhận tranh mới").uncheck();
  });
  const closed = await db.from("mediums").select("accepting").eq("id", id).single();
  expect(closed.data).toEqual({ accepting: false });
  await postingFormOffers(form, label, false);
  await student.close();

  // No work uses it: deleted.
  await page.goto("/admin/mediums");
  await page.getByRole("button", { name: `Xoá chất liệu ${label}` }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã xoá chất liệu." })).toBeVisible();
  await expect(page.getByRole("list", { name: "Các chất liệu, theo thứ tự" })).not.toContainText(label);
  const left = await db.from("mediums").select("id").eq("id", id);
  expect(left.data).toEqual([]);
});

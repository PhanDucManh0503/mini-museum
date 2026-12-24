import { expect, test, type Page } from "@playwright/test";
import { works } from "./support";
import { secretClient, signedInAccount } from "./supabase";

// Admins manage the exhibition's sections (DB.11, DB.12): a new section is at once a choice in the posting form; on its
// own page it gets an introduction and one of its works as its picture; one work moves to another section, picked
// from its list; a palette made from three colours becomes its room's; then its works move to another section and the
// empty section is deleted. Runs only against a local Supabase (E2E_SUPABASE=1, started by CI's "Posting and
// reviewing with Supabase" job): never the hosted project.

/** The test's section, works and palette, removed afterwards even if the test stops halfway. */
let made: { label: string; works: string[]; palette?: string } | undefined;
test.afterEach(async () => {
  if (!made) return;
  const db = secretClient();
  if (made.works.length) await db.from("artworks").delete().in("code", made.works);
  await db.from("themes").delete().eq("label", made.label);
  if (made.palette) await db.from("palettes").delete().eq("label", made.palette);
  made = undefined;
});

const random = () => Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8);

/** A work code neither the sample nor an earlier run has. */
function newCode(): string {
  let code: string;
  do code = `s${Math.random().toString(36).slice(2, 7).padEnd(5, "0")}`;
  while (works.some((w) => w.code === code));
  return code;
}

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

test("an admin adds a section, gives it a picture, moves its works, makes it a palette, then deletes it", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  // Some thirty steps, each a save or a page: over 30 seconds on a busy CI machine.
  test.setTimeout(120_000);
  const db = secretClient();
  const label = `Khu thử ${random()}`;
  made = { label, works: [] };
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Thử" });
  await context.addCookies(admin.cookies);

  await addSection(page, label);
  const section = await db.from("themes").select("id, letter, accepting").eq("label", label).single();
  if (section.error) throw section.error;
  expect(section.data).toMatchObject({ id: expect.stringMatching(/^khu-thu-/), accepting: true });
  const id = section.data.id;

  // A student posting a work now finds it among the sections.
  const student = await browser.newContext();
  await student.addCookies((await signedInAccount(db, baseURL!)).cookies);
  const form = await student.newPage();
  await form.goto("/account/artworks/new");
  await expect(form.getByText(label, { exact: true })).toBeVisible();
  await student.close();

  // Two works sent there (a picture each, as after an upload; no file needed here): one on show (it may be the
  // section's picture), one waiting for review. A row without a picture would be an unsent draft.
  const [shownCode, pendingCode] = [newCode(), newCode()];
  const sent = (code: string) => ({
    original_path: `${admin.id}/${code}/original.jpg`,
    image_width: 800,
    image_height: 600,
  });
  const inserted = await db.from("artworks").insert([
    {
      code: shownCode,
      owner_id: admin.id,
      title: "Tranh làm ảnh khu",
      theme: id,
      status: "approved",
      ...sent(shownCode),
    },
    {
      code: pendingCode,
      owner_id: admin.id,
      title: "Tranh chuyển một mình",
      theme: id,
      status: "pending",
      ...sent(pendingCode),
    },
  ]);
  if (inserted.error) throw inserted.error;
  made.works.push(shownCode, pendingCode);

  // A section that does not exist has no page.
  expect((await page.goto("/admin/themes/khong-co-khu-nay"))?.status()).toBe(404);

  // Its own page: an introduction, and the work on show as its picture.
  await page.goto("/admin/themes");
  await page.getByRole("link", { name: `Sửa khu ${label}` }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/themes/${id}$`));
  const intro = `Phòng thử ${random()}: tranh của các bạn.`;
  await page.getByLabel("Lời giới thiệu", { exact: true }).fill(intro);
  await page.getByRole("button", { name: "Dùng tranh Tranh làm ảnh khu làm ảnh khu" }).click();
  await page.getByRole("button", { name: "Lưu khu" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã lưu khu." })).toBeVisible();
  const saved = await db.from("themes").select("intro, cover_code, cover_path").eq("id", id).single();
  expect(saved.data).toEqual({ intro, cover_code: shownCode, cover_path: null });

  // One work, picked from the list, moves to Anime.
  await page.getByRole("checkbox", { name: "Chọn tranh Tranh chuyển một mình" }).check();
  await page.getByLabel("Chuyển tranh đã chọn sang khu").selectOption("anime");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Chuyển 1 tranh đã chọn" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã chuyển 1 tranh." })).toBeVisible();
  await expect(page.getByRole("list", { name: `Tranh của khu ${label}` })).not.toContainText("Tranh chuyển một mình");
  const movedOne = await db.from("artworks").select("theme").eq("code", pendingCode).single();
  expect(movedOne.data?.theme).toBe("anime");

  // A palette made from three colours, the other eight worked out from them.
  const palette = `Bộ màu thử ${random()}`;
  made.palette = palette;
  await page.goto("/admin/themes");
  await page.getByRole("button", { name: "Tạo bộ màu" }).click();
  await page.getByLabel("Tên bộ màu").fill(palette);
  await page.getByLabel("Màu tường", { exact: true }).fill("#f4efe6");
  await page.getByLabel("Màu nhấn", { exact: true }).fill("#3a5f2b");
  await page.getByLabel("Màu sàn", { exact: true }).fill("#8a6a4a");
  await page.getByRole("button", { name: "Lưu bộ màu" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Đã lưu bộ màu “${palette}”.` })).toBeVisible();
  const colours = await db
    .from("palettes")
    .select("id, builtin, wall, accent, floor, banner_text")
    .eq("label", palette);
  expect(colours.data).toEqual([
    {
      id: expect.stringMatching(/^bo-mau-thu-/),
      builtin: false,
      wall: "#f4efe6",
      accent: "#3a5f2b",
      floor: "#8a6a4a",
      banner_text: expect.stringMatching(/^#[0-9a-f]{6}$/),
    },
  ]);

  // ...and given to the section.
  await page.goto(`/admin/themes/${id}`);
  await page.getByRole("group", { name: "Màu phòng 3D" }).getByText(palette, { exact: true }).click();
  await expect(page.getByRole("radio", { name: palette })).toBeChecked();
  // Its picture was hidden while the page was open: the section saves, without that picture (P1.21).
  await db.from("artworks").update({ status: "hidden" }).eq("code", shownCode);
  await page.getByRole("button", { name: "Lưu khu" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã lưu khu." })).toBeVisible();
  const painted = await db.from("themes").select("palette, cover_code").eq("id", id).single();
  expect(painted.data).toEqual({ palette: colours.data?.[0].id, cover_code: null });
  await db.from("artworks").update({ status: "approved" }).eq("code", shownCode);

  // Its last work moves to Anime with the whole-section move, which also clears its picture.
  await page.goto("/admin/themes");
  await page.getByLabel("Chuyển mọi tranh của khu").selectOption(id);
  await page.getByLabel("sang khu").selectOption("anime");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Chuyển tranh" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã chuyển 1 tranh sang khu mới." })).toBeVisible();
  const moved = await db.from("artworks").select("theme").eq("code", shownCode).single();
  expect(moved.data?.theme).toBe("anime");

  // Empty now: deleted.
  await page.getByLabel("Xoá khu không còn tranh").selectOption(id);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Xoá khu" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã xoá khu." })).toBeVisible();
  await expect(page.getByRole("list", { name: "Các khu, theo thứ tự" })).not.toContainText(label);
  const left = await db.from("themes").select("id").eq("id", id);
  expect(left.data).toEqual([]);
});

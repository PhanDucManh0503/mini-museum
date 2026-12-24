import { readFileSync } from "node:fs";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { shown, works } from "./support";
import { secretClient, signedInAccount } from "./supabase";

// An admin approves a waiting work and later hides it, as a visitor then sees it (P3.10); a student edits a work on
// show, which stays as it was until an admin accepts the edit (P2.11). Runs only against a local Supabase
// (E2E_SUPABASE=1, started by CI's "Posting and reviewing with Supabase" job): never the hosted project.

/**
 * A work waiting for review, as a finished upload leaves it (finishSubmission in src/lib/artworks/actions.ts): the
 * posting itself is e2e/posting.spec.ts. Sent a week ago, so it stays near the top of the queue (oldest first, 30
 * shown) even when earlier runs left works waiting in the same database. `steps` drawing-process photos (QV.4) are
 * stored next to it, as the posting form leaves them: here darker copies of the picture, which has the same shape. With
 * `voice`, a recording too (3D.7): a WebM header and silence, which is all approving checks before copying it.
 */
async function waitingWork(db: SupabaseClient, ownerId: string, steps = 0, voice = false) {
  const picture = shown.find((w) => w.imageUrl.endsWith(".jpg"))!;
  const bytes = readFileSync(`public${picture.imageUrl}`);
  const { width, height } = await sharp(bytes).metadata();
  // Letters only: a long run of digits in a title is refused as a phone number.
  const title = `Tranh duyệt ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
  let code: string;
  do code = `e${Math.random().toString(36).slice(2, 7).padEnd(5, "0")}`;
  while (works.some((w) => w.code === code));

  const row = await db
    .from("artworks")
    .insert({ code, owner_id: ownerId, title, theme: "anime", status: "pending" })
    .select("id")
    .single();
  if (row.error) throw row.error;
  const path = `${ownerId}/${row.data.id}/original.jpg`;
  const upload = await db.storage.from("originals").upload(path, bytes, { contentType: "image/jpeg" });
  if (upload.error) throw upload.error;
  for (let step = 1; step <= steps; step++) {
    const photo = await sharp(bytes).modulate({ brightness: 0.4 + 0.2 * step }).jpeg().toBuffer();
    const stored = await db.storage
      .from("originals")
      .upload(`${ownerId}/${row.data.id}/process-${step}.jpg`, photo, { contentType: "image/jpeg" });
    if (stored.error) throw stored.error;
  }
  const recording = `${ownerId}/${row.data.id}/voice.webm`;
  if (voice) {
    const bytes = new Uint8Array(4096);
    bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
    const stored = await db.storage.from("originals").upload(recording, bytes, { contentType: "audio/webm" });
    if (stored.error) throw stored.error;
  }
  const finished = await db
    .from("artworks")
    .update({
      original_path: path,
      image_width: width,
      image_height: height,
      process_steps: steps,
      audio_path: voice ? recording : null,
      submitted_at: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    })
    .eq("id", row.data.id);
  if (finished.error) throw finished.error;
  return { code, title };
}

/** The test's work, while it may be on display: hidden again if the test stops before the admin hides it. */
let made: string | undefined;
test.afterEach(async () => {
  if (made) await secretClient().from("artworks").update({ status: "hidden" }).eq("code", made).eq("status", "approved");
  made = undefined;
});

test("an admin approves a waiting work, which joins the exhibition; hidden, its old link shows a notice", async ({
  page,
  context,
  baseURL,
}) => {
  // Approving and showing make the public pictures with sharp: more than the default 30 s on a CI machine.
  test.setTimeout(120_000);
  const db = secretClient();
  const student = await signedInAccount(db, baseURL!, { displayName: "Bạn Vẽ" });
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Duyệt" });
  const { code, title } = await waitingWork(db, student.id, 2, true);
  made = code;
  const onGallery = page.locator(`a[href="/artworks/${code}"]`);

  // Not public yet.
  await page.goto(`/artworks/${code}`);
  await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang này" })).toBeVisible();

  // The admin area is not the student's: the same 404 as a wrong address, without its menu.
  await context.addCookies(student.cookies);
  await page.goto("/admin/review");
  await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang này" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Khu quản trị" })).toHaveCount(0);
  // Nor are its API routes, which check by themselves (the proxy does not run for them): the admin gets the file.
  const excel = async () => (await page.request.get("/api/admin/stats-xlsx?ky=7")).status();
  expect(await excel()).toBe(404);
  const aiCheck = { data: { artworkId: crypto.randomUUID() } };
  expect((await page.request.post("/api/admin/ai-check", aiCheck)).status()).toBe(404);
  await context.clearCookies();

  // An admin lands on the admin home, in the admin's own frame (no exhibition header), and goes to the review desk.
  await context.addCookies(admin.cookies);
  expect(await excel()).toBe(200);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Tổng quan" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Điều hướng chính" })).toHaveCount(0);
  const adminMenu = page.getByRole("navigation", { name: "Khu quản trị" });
  await adminMenu.getByRole("link", { name: "Duyệt tranh" }).click();
  await expect(page).toHaveURL(/\/admin\/review$/);
  await expect(adminMenu.getByRole("link", { name: "Duyệt tranh" })).toHaveAttribute("aria-current", "page");

  // The admin sees the drawing-process photos the student sent (QV.5), and approves it from the queue.
  const process = page.getByRole("region", { name: `Quá trình vẽ của ${title}` });
  for (const step of [1, 2]) {
    const photo = process.getByRole("img", { name: `${title}: bước ${step}` });
    await expect(photo).toBeVisible();
    // Loaded through its short-lived link, not a broken image.
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  // And can listen to the recording before approving it (3D.7). On this work's card: the queue is shared with the
  // posting flow's works, which come with recordings too.
  const review = page.getByRole("form", { name: `Duyệt tranh ${title}` });
  const card = page.getByRole("listitem").filter({ has: review });
  await expect(card.locator('audio[src*="/voice.webm"]')).toHaveCount(1);
  await review.getByRole("button", { name: "Duyệt" }).click();
  // The page refreshes once the pictures are made: the work leaves the queue, and the confirmation stays above it.
  await expect(review).toHaveCount(0, { timeout: 60_000 });
  const done = page.getByRole("status").getByRole("listitem").filter({ hasText: title });
  await expect(done).toContainText("Đã duyệt: tranh đã lên triển lãm.");
  await expect(done.getByRole("link", { name: "Xem trang tranh" })).toHaveAttribute("href", `/artworks/${code}`);
  const approved = await db.from("artworks").select("status, display_path").eq("code", code).single();
  expect(approved.data).toMatchObject({ status: "approved", display_path: expect.stringContaining(`${code}/`) });

  // A visitor finds it in the exhibition and opens it.
  await context.clearCookies();
  await page.goto("/gallery");
  await onGallery.first().click();
  await expect(page).toHaveURL(new RegExp(`/artworks/${code}$`));
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  // With its drawing process: the photos made public on approval play before the finished picture.
  // (Found by address: the viewer plays on its own, and only the step on screen has a name.)
  await page.getByRole("button", { name: "Xem quá trình vẽ · 3 bước" }).click();
  for (const step of [1, 2]) {
    const photo = page.locator(`img[src$="/storage/v1/object/public/artworks/${code}/v1/process-${step}.webp"]`);
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  // And the student's recording, copied next to the public pictures.
  const voice = page.locator(`audio[src$="/storage/v1/object/public/artworks/${code}/v1/voice.webm"]`);
  await expect(voice).toHaveCount(1);
  expect((await page.request.get((await voice.getAttribute("src"))!)).status()).toBe(200);

  // The admin hides it from the list of works on show, which it then leaves: the confirmation stays above the list.
  await context.addCookies(admin.cookies);
  await page.goto(`/admin/artworks?trang_thai=approved&q=${encodeURIComponent(title)}`);
  await page.getByText("Ẩn khỏi triển lãm").click();
  await page.getByRole("button", { name: "Ẩn", exact: true }).click();
  await expect(page.getByRole("status").getByRole("listitem").filter({ hasText: title })).toContainText("Đã ẩn", {
    timeout: 30_000,
  });
  await expect(page.getByText("Không tìm thấy tranh nào.")).toBeVisible();

  // Both decisions are in the history (P3.14), newest first, with who made them; the admin's name filters it.
  await adminMenu.getByRole("link", { name: "Lịch sử thao tác" }).click();
  const lines = page.getByRole("list", { name: "Thao tác, mới nhất trước" }).getByRole("listitem");
  const ofWork = lines.filter({ hasText: code });
  await expect(ofWork.first()).toContainText("Ẩn tranh");
  await expect(ofWork.nth(1)).toContainText("Duyệt tranh");
  await ofWork.first().getByRole("link", { name: "Cô Duyệt" }).click();
  await expect(page.getByLabel("Người làm")).toHaveValue(admin.id);
  await expect(lines).toHaveCount(2);

  // The works list shows as many a page as the admin picks; the choice stays from page to page.
  await page.goto("/admin/artworks?trang_thai=approved");
  const cards = page.getByRole("list", { name: "Các tranh" }).locator(":scope > li");
  await expect(cards).toHaveCount(20);
  await page.getByRole("link", { name: "5 mục mỗi trang" }).click();
  await expect(page).toHaveURL(/[?&]so=5(&|$)/);
  await expect(cards).toHaveCount(5);
  await page.getByRole("link", { name: "Trang 2" }).click();
  await expect(page).toHaveURL(/so=5&trang=2/);
  await expect(cards).toHaveCount(5);
  // A page that no longer exists shows the last one, here and in the review queue (P1.20).
  await page.goto("/admin/artworks?trang_thai=approved&so=20&trang=999");
  await expect(cards.first()).toBeVisible();
  const pager = page.getByRole("navigation", { name: "Trang", exact: true });
  await expect(pager.locator("[aria-current=page]")).toHaveText(/^\d\d?$/);
  await page.goto("/admin/review?trang=999");
  await expect(page.getByRole("heading", { level: 1, name: "Duyệt tranh" })).toBeVisible();

  // Enter while editing the tour saves nothing: only "Lưu tour" does (P1.20).
  await page.goto("/admin/tour");
  await page.getByLabel("Tên tour", { exact: true }).fill("Tour đang sửa dở");
  await page.getByLabel("Tên tour", { exact: true }).press("Enter");
  await page.getByLabel("Thêm điểm dừng").fill("a");
  await page.getByLabel("Thêm điểm dừng").press("Enter");
  await expect(page.getByText("Có thay đổi chưa lưu.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Bỏ thay đổi" }).click();
  await expect(page.getByText("Không có thay đổi chưa lưu.")).toBeVisible();

  // The admin signs out from the admin area, on a phone too: it is their only page with the button.
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);

  // Its old link (and printed QR code) now shows the notice, and the exhibition no longer has it.
  await context.clearCookies();
  await page.goto(`/artworks/${code}`);
  await expect(page.getByRole("heading", { name: "Tác phẩm này hiện không được trưng bày" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Về khu triển lãm" })).toBeVisible();
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(onGallery).toHaveCount(0);
});

test("confirming an account, closing a work's reports, granting a teacher admin rights: each confirmation stays", async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  // Three accounts and two browsers, page after page: over 30 seconds on a busy CI machine.
  test.setTimeout(120_000);
  const db = secretClient();
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Duyệt" });
  // Letters only: a long run of digits in a name is refused as a phone number.
  const name = `Bạn Chờ ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
  const waiting = await signedInAccount(db, baseURL!, { status: "pending", displayName: name });
  // One open report per work and reason: each project reports its own work, after closing what earlier runs left.
  const reported = shown[testInfo.project.name === "phone" ? 1 : 0];
  const closed = await db.from("reports").update({ status: "resolved" }).eq("code", reported.code).eq("status", "open");
  if (closed.error) throw closed.error;

  // A visitor reports the work from its page (P2.8): saved with the reason, nothing about who sent it.
  await page.goto(`/artworks/${reported.code}`);
  const dialog = page.getByRole("dialog", { name: "Báo cáo tranh này" });
  await expect(async () => {
    await page.getByRole("button", { name: "Báo cáo" }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.locator('input[value="other"]').check();
  await dialog.getByRole("button", { name: "Gửi báo cáo" }).click();
  await expect(dialog.getByRole("status")).toContainText("Cảm ơn bạn đã báo", { timeout: 30_000 });
  const report = await db.from("reports").select("reason, count").eq("code", reported.code).eq("status", "open");
  expect(report.data).toEqual([{ reason: "other", count: 1 }]);
  await context.addCookies(admin.cookies);

  // "Chờ xác nhận", the tab /admin/accounts opens on: confirming takes the account out of it.
  await page.goto("/admin/accounts");
  // The card is the item with the button: the confirmation above the list is an item with the name too.
  const account = page
    .getByRole("listitem")
    .filter({ hasText: name })
    .filter({ has: page.getByRole("button", { name: "Xác nhận" }) });
  await account.getByRole("button", { name: "Xác nhận" }).click();
  await expect(account).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole("status").getByRole("listitem").filter({ hasText: name })).toContainText("Đã xác nhận");
  const confirmed = await db.from("profiles").select("status").eq("id", waiting.id).single();
  expect(confirmed.data).toEqual({ status: "active" });

  // Closed reports leave /admin/reports, which lists only open ones.
  await page.goto("/admin/reports");
  // Found by the link to its page: a short title such as "Ana" could match other text.
  const card = page
    .getByRole("listitem")
    .filter({ has: page.locator(`a[href="/artworks/${reported.code}"]`) })
    .filter({ has: page.getByRole("button", { name: "Đánh dấu đã xử lý" }) });
  // Another report arrives while the page is open: closing leaves it open, and the card shows it (P1.21).
  const newer = await db.from("reports").insert({ code: reported.code, reason: "not_own_work" });
  if (newer.error) throw newer.error;
  await card.getByRole("button", { name: "Đánh dấu đã xử lý" }).click();
  await expect(page.getByRole("status").getByRole("listitem").filter({ hasText: reported.title })).toBeVisible({
    timeout: 30_000,
  });
  const open = await db.from("reports").select("reason").eq("code", reported.code).eq("status", "open");
  expect(open.data).toEqual([{ reason: "not_own_work" }]);
  await card.getByRole("button", { name: "Đánh dấu đã xử lý" }).click();
  await expect(card).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole("status").getByRole("listitem").filter({ hasText: reported.title })).toContainText(
    "Đã đánh dấu báo cáo đã xử lý.",
  );

  // A teacher signs up and asks for admin rights (P3.12): a waiting page instead of the student's corner, and /admin
  // stays a 404 until the super admin grants the rights; then /account sends them to the admin home.
  const teacherName = `Cô Mới ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
  const teacher = await signedInAccount(db, baseURL!, { withProfile: false });
  const head = await signedInAccount(db, baseURL!, { role: "super_admin", displayName: "Thầy Quản Trị" });
  await context.clearCookies();
  await context.addCookies(teacher.cookies);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/welcome/);
  // A refused name keeps the choice: falling back to "student" would lose the request for good (P1.18).
  await page.getByLabel("Tên hiển thị").fill("cô 0912345678");
  await page.getByRole("radio", { name: /Giáo viên, cán bộ nhà trường/ }).check();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tên hiển thị" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("radio", { name: /Giáo viên, cán bộ nhà trường/ })).toBeChecked();
  await page.getByLabel("Tên hiển thị").fill(teacherName);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await expect(page.getByRole("heading", { name: "Đang chờ cấp quyền quản trị" })).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("navigation", { name: "Góc của em" })).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Không tìm thấy trang này" })).toBeVisible();

  // The super admin grants the rights in another browser; the teacher's waiting page, still open, moves to the admin
  // home by itself: nobody types /admin.
  await page.goto("/account");
  const headContext = await browser.newContext({ baseURL });
  await headContext.addCookies(head.cookies);
  const headPage = await headContext.newPage();
  await headPage.goto("/admin/accounts?xem=xin-quyen");
  const request = headPage
    .getByRole("listitem")
    .filter({ hasText: teacherName })
    .filter({ has: headPage.getByRole("button", { name: "Cấp quyền quản trị" }) });
  await request.getByRole("button", { name: "Cấp quyền quản trị" }).click();
  await expect(request).toHaveCount(0, { timeout: 30_000 });
  const granted = await db.from("profiles").select("role, status").eq("id", teacher.id).single();
  expect(granted.data).toEqual({ role: "admin", status: "active" });
  await headContext.close();

  await expect(page).toHaveURL(/\/admin$/, { timeout: 45_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Tổng quan" })).toBeVisible();
});

test("an account deleted while still signed in: /welcome says so and signs out, it never fails on save", async ({
  page,
  context,
  baseURL,
}) => {
  // Two accounts, each signed out in turn: close to the default 30 s on a busy CI machine.
  test.setTimeout(90_000);
  // An admin deletes an account whose owner is still on /welcome: the session token stays valid for up to an hour,
  // so before #19 saving failed with "Chưa lưu được…" forever and the page had no way to sign out.
  const db = secretClient();
  const deleted = async (id: string) => {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) throw error;
  };
  const signedOut = async () => {
    await expect(page).toHaveURL(/\/login\?error=deleted$/, { timeout: 30_000 });
    await expect(page.getByRole("alert").filter({ hasText: "Tài khoản này đã bị xoá" })).toBeVisible();
    // Signed out for real: /welcome now asks to sign in instead of showing the form again.
    await page.goto("/welcome");
    await expect(page).toHaveURL(/\/login\?next=/);
  };

  // Deleted, then the page is loaded again: a notice and a sign-out button instead of the form.
  const reloaded = await signedInAccount(db, baseURL!, { withProfile: false });
  await context.addCookies(reloaded.cookies);
  await page.goto("/welcome");
  await expect(page.getByRole("button", { name: "Dùng Gmail khác" })).toBeVisible();
  await deleted(reloaded.id);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Tài khoản này đã bị xoá" })).toBeVisible();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await signedOut();

  // Deleted while the form is open: saving signs out with the same message.
  const saving = await signedInAccount(db, baseURL!, { withProfile: false });
  await context.addCookies(saving.cookies);
  await page.goto("/welcome");
  await page.getByLabel("Tên hiển thị").fill("Bạn Bị Xoá");
  await page.getByRole("checkbox").check();
  await deleted(saving.id);
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await signedOut();
});

test("a student edits a work on show, which waits for an admin; locking the account and removing the work delete its files", async ({
  page,
  context,
  baseURL,
}) => {
  // Approving and accepting make public pictures with sharp: more than the default 30 s on a CI machine.
  test.setTimeout(180_000);
  const db = secretClient();
  // Letters only: a long run of digits in a name is refused as a phone number.
  const studentName = `Bạn Sửa ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
  const student = await signedInAccount(db, baseURL!, { displayName: studentName });
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Duyệt" });
  const { code, title } = await waitingWork(db, student.id);
  made = code;
  const edited = `${title} sửa`;
  // A visitor opens the work's page until it shows `name`: a render that started before an admin's change may be
  // served for a few seconds after it (src/lib/artworks/public-pages.ts).
  const visitorSees = (name: string) =>
    expect(async () => {
      await page.goto(`/artworks/${code}`);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

  // On show the way every work gets there: an admin approves it (seeding it as approved would skip the cache refresh).
  await context.addCookies(admin.cookies);
  await page.goto("/admin/review");
  const approve = page.getByRole("form", { name: `Duyệt tranh ${title}` });
  await approve.getByRole("button", { name: "Duyệt" }).click();
  await expect(approve).toHaveCount(0, { timeout: 60_000 });
  await context.clearCookies();

  // The student sends an edit of the title.
  await context.addCookies(student.cookies);
  await page.goto(`/account/artworks/${code}/edit`);
  await page.getByLabel("Tên tranh").fill(edited);
  await page.getByRole("button", { name: "Gửi bản sửa" }).click();
  await expect(page.getByRole("status")).toContainText("Đã gửi bản sửa", { timeout: 30_000 });
  await page.goto("/account/artworks");
  await expect(page.getByRole("listitem").filter({ hasText: code })).toContainText("Bản sửa đang chờ giáo viên duyệt");

  // Sent too soon: the student takes it back (P2.11), and the form starts again from the work on show.
  await page.goto(`/account/artworks/${code}/edit`);
  await page.getByRole("button", { name: "Huỷ bản sửa", exact: true }).click();
  await page.getByRole("button", { name: "Có, huỷ bản sửa" }).click();
  await expect(page.getByRole("status")).toContainText("Đã huỷ bản sửa", { timeout: 30_000 });
  await expect(page.getByLabel("Tên tranh")).toHaveValue(title);
  const work = await db.from("artworks").select("id").eq("code", code).single();
  const waiting = await db.from("artwork_edits").select("artwork_id").eq("artwork_id", work.data!.id);
  expect(waiting.data).toEqual([]);

  // And sends it again.
  await page.getByLabel("Tên tranh").fill(edited);
  await page.getByRole("button", { name: "Gửi bản sửa" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã gửi bản sửa" })).toBeVisible({ timeout: 30_000 });

  // Visitors still see the version on show.
  await context.clearCookies();
  await visitorSees(title);

  // The admin accepts it from the list of edits on /admin/review.
  await context.addCookies(admin.cookies);
  await page.goto("/admin/review");
  const review = page.getByRole("form", { name: `Duyệt bản sửa ${edited}` });
  await review.getByRole("button", { name: "Duyệt bản sửa" }).click();
  await expect(review).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole("status").getByRole("listitem").filter({ hasText: edited })).toContainText(
    "Đã duyệt bản sửa",
  );
  const saved = await db.from("artworks").select("title, status").eq("code", code).single();
  expect(saved.data).toEqual({ title: edited, status: "approved" });

  // Visitors see the edit.
  await context.clearCookies();
  await visitorSees(edited);

  // The student asks for it to be taken down, then takes the request back (P2.7): it stays on show.
  const asked = async () =>
    (await db.from("artworks").select("status, removal_requested_at").eq("code", code).single()).data;
  await context.addCookies(student.cookies);
  await page.goto("/account/artworks");
  const mine = page.getByRole("listitem").filter({ hasText: code });
  await mine.getByRole("button", { name: "Xin gỡ tranh" }).click();
  await mine.getByRole("button", { name: "Gửi yêu cầu" }).click();
  await expect(mine.getByText("Em đã xin gỡ tranh này.")).toBeVisible({ timeout: 30_000 });
  expect(await asked()).toEqual({ status: "approved", removal_requested_at: expect.any(String) });
  await mine.getByRole("button", { name: "Huỷ yêu cầu gỡ" }).click();
  await expect(mine.getByRole("button", { name: "Xin gỡ tranh" })).toBeVisible({ timeout: 30_000 });
  expect(await asked()).toEqual({ status: "approved", removal_requested_at: null });
  await context.clearCookies();

  // Locking the account takes the public pictures away too; unlocking makes the same ones again.
  const publicFiles = async () =>
    ((await db.storage.from("artworks").list(`${code}/v1`)).data ?? []).map((f) => f.name).sort();
  const original = async () =>
    ((await db.storage.from("originals").list(`${student.id}/${work.data!.id}`)).data ?? []).map((f) => f.name);
  const pictures = await publicFiles();
  expect(pictures).toContain("display.webp");
  await context.addCookies(admin.cookies);
  await page.goto(`/admin/accounts?xem=tat-ca&so=50`);
  const account = page.getByRole("listitem").filter({ hasText: studentName }).filter({ has: page.locator("form") });
  await account.locator("summary", { hasText: "Khoá tài khoản" }).click();
  await account.getByLabel(/Lý do/).fill("Thử khoá");
  await account.getByRole("button", { name: "Khoá", exact: true }).click();
  await expect.poll(publicFiles, { timeout: 30_000 }).toEqual([]);
  expect(await original()).toContain("original.jpg");
  await page.goto(`/admin/accounts?xem=dang-khoa&so=50`);
  await account.getByRole("button", { name: "Mở khoá" }).click();
  await expect
    .poll(async () => (await db.from("profiles").select("status").eq("id", student.id).single()).data, { timeout: 30_000 })
    .toEqual({ status: "active" });
  expect(await publicFiles()).toEqual(pictures);

  // Removed for good: no file of the work stays anywhere, the original included.
  await page.goto(`/admin/artworks?q=${code}`);
  await page.locator("summary", { hasText: "Gỡ hẳn" }).click();
  await page.getByRole("checkbox", { name: /Gỡ rồi thì không hiện lại được/ }).check();
  await page.getByRole("button", { name: "Gỡ", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã gỡ hẳn và xoá mọi file" })).toBeVisible({ timeout: 30_000 });
  expect([await publicFiles(), await original()]).toEqual([[], []]);
  await context.clearCookies();
  await page.goto(`/artworks/${code}`);
  await expect(page.getByRole("heading", { name: "Tác phẩm này" })).toBeVisible();
});

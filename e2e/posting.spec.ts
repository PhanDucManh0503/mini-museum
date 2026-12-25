import { expect, test } from "@playwright/test";
import { shown } from "./support";
import { secretClient, signedInAccount } from "./supabase";

// The whole posting flow with a real sign-in, database and storage (P2.10). Runs only against a local Supabase
// (E2E_SUPABASE=1, started by CI's "Posting and reviewing with Supabase" job): never against the hosted project.

// A fake microphone (Chrome plays a beep) for the student's own recording (3D.7), allowed without asking.
test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
  permissions: ["microphone"],
});

test("a student posts a straightened drawing with a process photo and a recording, redoes them; it waits unseen", async ({
  page,
  context,
  request,
  baseURL,
}) => {
  // Signs up, shrinks, uploads and checks a real picture: more than the default 30 s on a CI machine.
  test.setTimeout(120_000);
  const admin = secretClient();
  const { cookies } = await signedInAccount(admin, baseURL!);
  await context.addCookies(cookies);
  // Letters only: a long run of digits in a title is refused as a phone number.
  const title = `Tranh thử ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;

  await page.goto("/account/artworks/new");
  await expect(page.getByRole("heading", { level: 1, name: "Đăng tranh" })).toBeVisible();
  await page.setInputFiles("#image", `public${shown[0].imageUrl}`);

  // No AI help, with a picture chosen or not (P4.9).
  await expect(page.getByRole("button", { name: "Căn ảnh" })).toBeVisible();
  await expect(page.getByRole("button", { name: /\bAI\b/ })).toHaveCount(0);

  // Straighten it first (P2.12): the straightened copy replaces the picked file.
  await page.getByRole("button", { name: "Căn ảnh" }).click();
  await page.getByRole("button", { name: "Dùng ảnh đã căn" }).click();
  await expect(page.getByText("Ảnh đã được căn.")).toBeVisible();

  // One drawing-process photo (QV.3): aligned onto the straightened picture in the browser before sending.
  await page.getByLabel("Thêm ảnh quá trình").setInputFiles(`public${shown[1].imageUrl}`);
  await expect(page.getByAltText("Bước 1 đã nắn")).toBeVisible({ timeout: 60_000 });

  // A few seconds in their own voice (3D.7), listened back before sending.
  await page.getByRole("button", { name: "Bắt đầu thu" }).click();
  await expect(page.getByText(/Đang thu 0:0[2-9]/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Dừng thu" }).click();
  await expect(page.getByRole("button", { name: "Bỏ bản thu" })).toBeVisible();

  // Recording again with a microphone that no longer opens keeps that recording, on screen and in what is sent (P1.18).
  await page.evaluate(() => {
    const { mediaDevices } = navigator;
    const open = mediaDevices.getUserMedia.bind(mediaDevices);
    mediaDevices.getUserMedia = async () => {
      mediaDevices.getUserMedia = open;
      throw new DOMException("busy", "NotReadableError");
    };
  });
  await page.getByRole("button", { name: "Thu lại" }).click();
  await expect(page.getByText("Bản thu trước vẫn còn và sẽ được gửi.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Bỏ bản thu" })).toBeVisible();

  // The links the browser uploads with, kept as a student could keep them.
  const uploadLinks: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "PUT" && r.url().includes("/object/upload/sign/originals/")) uploadLinks.push(r.url());
  });

  await page.getByLabel("Tên tranh").fill(title);
  await page.getByText("Anime", { exact: true }).click();
  await page.getByRole("checkbox", { name: /Em là người vẽ bức tranh này/ }).check();
  await page.getByRole("button", { name: "Gửi tranh" }).click();

  const sent = page.getByRole("status").filter({ hasText: "Đã gửi tranh, đang chờ giáo viên duyệt." });
  await expect(sent).toBeVisible({ timeout: 60_000 });
  const code = (await sent.locator(".font-mono").textContent())!.trim();
  expect(code).toMatch(/^[a-z0-9]{6}$/);

  // In the database: waiting for review, with the straightened picture (a JPEG) checked and stored.
  const row = await admin
    .from("artworks")
    .select("status, title, original_path, process_steps, audio_path")
    .eq("code", code)
    .single();
  expect(row.data).toMatchObject({ status: "pending", title, process_steps: 1 });
  expect(row.data!.original_path).toMatch(/\/original\.jpg$/);
  expect(row.data!.audio_path).toMatch(/\/voice\.webm$/);
  // The aligned process photo (QV.4) and the recording (3D.7) are stored privately next to the picture.
  const folder = row.data!.original_path.replace(/\/original\.jpg$/, "");
  const stored = await admin.storage.from("originals").list(folder);
  expect(stored.data?.map((f) => f.name)).toEqual(expect.arrayContaining(["process-1.jpg", "voice.webm"]));

  // Once the server has checked the files, the same links cannot put others in their place: what a teacher looks at
  // is what gets published.
  expect(uploadLinks).toHaveLength(3);
  const sizes = async () =>
    Promise.all(
      [row.data!.original_path, `${folder}/process-1.jpg`, row.data!.audio_path].map(
        async (path) => (await admin.storage.from("originals").download(path)).data?.size,
      ),
    );
  const checked = await sizes();
  for (const link of uploadLinks) {
    const again = await request.put(link, {
      data: Buffer.from("not what was checked"),
      headers: { "content-type": "image/jpeg", "x-upsert": "true" },
    });
    expect(again.ok(), `a used upload link wrote again: ${new URL(link).pathname}`).toBe(false);
  }
  expect(await sizes()).toEqual(checked);

  // The student sees it among their works, waiting.
  await page.goto("/account/artworks");
  const item = page.getByRole("listitem").filter({ hasText: title });
  await expect(item.getByText("Chờ duyệt")).toBeVisible();

  // Before review the student redoes its extras (QV.3, 3D.7): a new recording replaces the old one, and the process
  // photos are redone with none, so the old one goes. The new recording waits under another name until the edit is
  // saved, then takes the work's.
  await page.goto(`/account/artworks/${code}/edit`);
  await page.getByRole("button", { name: "Làm lại ảnh quá trình" }).click();
  await expect(page.getByLabel("Thêm ảnh quá trình")).toHaveCount(1, { timeout: 30_000 });
  // Going back to the old recording while making a new one drops the new one (P1.18).
  await page.getByRole("button", { name: "Thu bản mới" }).click();
  await page.getByRole("button", { name: "Bắt đầu thu" }).click();
  await expect(page.getByText(/Đang thu 0:0[1-9]/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Giữ bản thu cũ" }).click();
  await expect(page.getByText("Tranh có bản thu âm của em.")).toBeVisible();
  await page.getByRole("button", { name: "Thu bản mới" }).click();
  await page.getByRole("button", { name: "Bắt đầu thu" }).click();
  await expect(page.getByText(/Đang thu 0:0[2-9]/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Dừng thu" }).click();
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu thay đổi.", { timeout: 60_000 });
  const edited = await admin.from("artworks").select("process_steps, audio_path").eq("code", code).single();
  expect(edited.data).toMatchObject({ process_steps: 0 });
  expect(edited.data!.audio_path).toMatch(/\/voice\.webm$/);
  const now = (await admin.storage.from("originals").list(folder)).data?.map((f) => f.name) ?? [];
  expect(now).toContain("voice.webm");
  expect(now.filter((name) => name.startsWith("process-") || name.startsWith("voice-"))).toEqual([]);

  // A visitor (no session) cannot open it, and it is not in the exhibition.
  expect((await request.get(`/artworks/${code}`)).status()).toBe(404);
  const gallery = await request.get("/gallery");
  expect(await gallery.text()).not.toContain(title);

  // Never shown, so the student deletes it without asking anyone (P2.7): the work and every file of it are gone.
  await page.goto("/account/artworks");
  await item.getByRole("button", { name: "Xoá tranh" }).click();
  await expect(item.getByText("Xoá hẳn bức tranh này?")).toBeVisible();
  await item.getByRole("button", { name: "Xoá tranh" }).click();
  await expect(item).toHaveCount(0, { timeout: 30_000 });
  expect((await admin.from("artworks").select("code").eq("code", code)).data).toEqual([]);
  expect((await admin.storage.from("originals").list(folder)).data).toEqual([]);
});

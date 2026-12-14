import { expect, test } from "@playwright/test";
import { shown } from "./support";
import { secretClient, signedInAccount } from "./supabase";

// The whole posting flow with a real sign-in, database and storage (P2.10). Runs only against a local Supabase
// (E2E_SUPABASE=1, started by CI's "Posting and reviewing with Supabase" job): never against the hosted project.

test("a confirmed student posts a straightened drawing with a process photo; it waits for review, unseen", async ({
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

  // Straighten it first (P2.12): the straightened copy replaces the picked file.
  await page.getByRole("button", { name: "Căn ảnh" }).click();
  await page.getByRole("button", { name: "Dùng ảnh đã căn" }).click();
  await expect(page.getByText("Ảnh đã được căn.")).toBeVisible();

  // One drawing-process photo (QV.3): aligned onto the straightened picture in the browser before sending.
  await page.getByLabel("Thêm ảnh quá trình").setInputFiles(`public${shown[1].imageUrl}`);
  await expect(page.getByAltText("Bước 1 đã nắn")).toBeVisible({ timeout: 60_000 });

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
    .select("status, title, original_path, process_steps")
    .eq("code", code)
    .single();
  expect(row.data).toMatchObject({ status: "pending", title, process_steps: 1 });
  expect(row.data!.original_path).toMatch(/\/original\.jpg$/);
  // The aligned process photo is stored privately next to the picture (QV.4).
  const folder = row.data!.original_path.replace(/\/original\.jpg$/, "");
  const stored = await admin.storage.from("originals").list(folder);
  expect(stored.data?.map((f) => f.name)).toContain("process-1.jpg");

  // The student sees it among their works, waiting.
  await page.goto("/account/artworks");
  const item = page.getByRole("listitem").filter({ hasText: title });
  await expect(item.getByText("Chờ duyệt")).toBeVisible();

  // A visitor (no session) cannot open it, and it is not in the exhibition.
  expect((await request.get(`/artworks/${code}`)).status()).toBe(404);
  const gallery = await request.get("/gallery");
  expect(await gallery.text()).not.toContain(title);
});

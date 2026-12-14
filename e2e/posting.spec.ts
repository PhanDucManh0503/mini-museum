import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { RULES_VERSION } from "../src/lib/auth/rules";
import { shown } from "./support";

// The whole posting flow with a real sign-in, database and storage (P2.10). Runs only against a local Supabase
// (E2E_SUPABASE=1, started by CI's "Posting with Supabase" job): never against the hosted project.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secret = process.env.SUPABASE_SECRET_KEY!;

/** A new confirmed student, signed in: the session cookies the site would set after Google sign-in. */
async function signedInStudent(baseURL: string) {
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = `pw-${crypto.randomUUID()}`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const id = created.data.user.id;
  // As /welcome makes it, then confirmed by a teacher (D5).
  const profile = await admin
    .from("profiles")
    .insert({ id, display_name: "Bạn Thử", rules_version: RULES_VERSION, status: "active" });
  if (profile.error) throw profile.error;

  const cookies: { name: string; value: string }[] = [];
  const session = createServerClient(url, publishable, {
    cookies: { getAll: () => cookies, setAll: (set) => void cookies.push(...set) },
  });
  const signedIn = await session.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  await expect.poll(() => cookies.length).toBeGreaterThan(0);
  return { admin, cookies: cookies.map(({ name, value }) => ({ name, value, url: baseURL })) };
}

test("a confirmed student posts a straightened drawing; it waits for review and visitors cannot see it", async ({
  page,
  context,
  request,
  baseURL,
}) => {
  // Signs up, shrinks, uploads and checks a real picture: more than the default 30 s on a CI machine.
  test.setTimeout(120_000);
  const { admin, cookies } = await signedInStudent(baseURL!);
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

  await page.getByLabel("Tên tranh").fill(title);
  await page.getByText("Anime", { exact: true }).click();
  await page.getByRole("checkbox", { name: /Em là người vẽ bức tranh này/ }).check();
  await page.getByRole("button", { name: "Gửi tranh" }).click();

  const sent = page.getByRole("status").filter({ hasText: "Đã gửi tranh, đang chờ giáo viên duyệt." });
  await expect(sent).toBeVisible({ timeout: 60_000 });
  const code = (await sent.locator(".font-mono").textContent())!.trim();
  expect(code).toMatch(/^[a-z0-9]{6}$/);

  // In the database: waiting for review, with the straightened picture (a JPEG) checked and stored.
  const row = await admin.from("artworks").select("status, title, original_path").eq("code", code).single();
  expect(row.data).toMatchObject({ status: "pending", title });
  expect(row.data!.original_path).toMatch(/\/original\.jpg$/);

  // The student sees it among their works, waiting.
  await page.goto("/account/artworks");
  const item = page.getByRole("listitem").filter({ hasText: title });
  await expect(item.getByText("Chờ duyệt")).toBeVisible();

  // A visitor (no session) cannot open it, and it is not in the exhibition.
  expect((await request.get(`/artworks/${code}`)).status()).toBe(404);
  const gallery = await request.get("/gallery");
  expect(await gallery.text()).not.toContain(title);
});

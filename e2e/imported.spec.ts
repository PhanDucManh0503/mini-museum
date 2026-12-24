import { expect, test } from "@playwright/test";
import { shown } from "./support";
import { secretClient, signedInAccount } from "./supabase";

// The sample's works copied into the database by `npm run import:supabase` (DB.5, DB.6), which CI's Supabase job runs
// before building: visitors get the database's copy, and an admin hides one and shows it again like any posted work,
// whatever sample.json says. Runs only against a local Supabase (E2E_SUPABASE=1): never the hosted project.

test("an imported work comes from the database: an admin hides it, then shows it again", async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  // Showing again makes new public pictures with sharp: more than the default 30 s on a CI machine.
  test.setTimeout(120_000);
  // One work per project, and not one the reviewing flow reports on (it uses the first two). A retry takes another:
  // the try before may have stopped while its work was hidden.
  const work = shown[shown.length - (testInfo.project.name === "phone" ? 2 : 1) - 2 * testInfo.retry];
  const db = secretClient();
  const imported = await db.from("artworks").select("status, owner_id, artist_name, image_version").eq("code", work.code).single();
  expect(imported.data).toMatchObject({ status: "approved", owner_id: null });
  // 1 as imported, more when this test has run on this database before.
  const version: number = imported.data!.image_version;
  const admin = await signedInAccount(db, baseURL!, { role: "admin", displayName: "Cô Duyệt" });
  // Opens the work's page as a visitor until it shows `heading`: a render that started before an admin's change may
  // be served for a few seconds after it (src/lib/artworks/public-pages.ts).
  const visitorSees = (heading: RegExp | string) =>
    expect(async () => {
      await context.clearCookies();
      await page.goto(`/artworks/${work.code}`);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

  // The database's copy: its link preview is the picture in Storage, not the one in public/artworks/.
  await visitorSees(work.title);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    new RegExp(`/storage/v1/object/public/artworks/${work.code}/v${version}/share\\.`),
  );

  // Hidden by an admin: sample.json still says approved, but the database wins.
  await context.addCookies(admin.cookies);
  await page.goto(`/admin/artworks?q=${work.code}`);
  await expect(page.getByText(`${imported.data!.artist_name} (nhập từ Drive)`)).toBeVisible();
  await page.getByText("Ẩn khỏi triển lãm").click();
  await page.getByRole("button", { name: "Ẩn", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã ẩn" })).toBeVisible({ timeout: 30_000 });
  await visitorSees("Tác phẩm này hiện không được trưng bày");

  // Shown again, with new pictures made from the imported original.
  await context.addCookies(admin.cookies);
  await page.goto(`/admin/artworks?q=${work.code}`);
  await page.getByRole("button", { name: "Hiện lại" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã hiện lại" })).toBeVisible({ timeout: 60_000 });
  const shownAgain = await db.from("artworks").select("status, image_version").eq("code", work.code).single();
  expect(shownAgain.data).toEqual({ status: "approved", image_version: version + 1 });
  await visitorSees(work.title);
});

#!/usr/bin/env node
/**
 * Copies the works of src/lib/artworks/catalog.json into Supabase (DB.6): one row in `artworks` per work, with the same
 * 6-character code, so printed QR codes keep working, and its pictures in Storage.
 *
 *   npm run import:supabase              # import the works not in the database yet
 *   npm run import:supabase -- --dry-run # list what would be imported, write nothing
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (from .env.local, or the environment), and supabase/schema.sql
 * run first. Run it again any time: a code already in the database is skipped, never overwritten, because admins
 * change imported works there afterwards (hide, edit, show again). Once a work is in the database the site shows the
 * database's copy and catalog.json only fills in codes not imported (src/lib/artworks/sources.ts).
 *
 * Per work, from the files `npm run import:drive` made in public/artworks/:
 *   artworks bucket  <code>/v1/display.<ext>, texture.<ext>, share.<ext>   the public pictures, as an approval makes
 *   originals bucket catalog/<code>/original.<ext>                         the display picture, kept as the original
 *                                                                          that "show again" remakes the pictures from
 *   and its drawing-process photos (processFrames before the picture itself, QV.4) as an approval leaves them:
 *   originals bucket catalog/<code>/process-<k>.jpg, artworks bucket <code>/v1/process-<k>.webp, process_steps = k
 * then the row: approved (or the catalog's status), no owner, artist_name from the catalog, approved_at = createdAt,
 * and an audit_log line `import` with the Drive file id. Files are uploaded before the row is written, so a failure
 * half-way leaves no row pointing at missing pictures, and the next run tries that work again.
 *
 * Checks at the end that every work of the catalog is in the database, as visitors read it (list_public_artworks):
 * exits with an error otherwise.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG = path.join(ROOT, "src/lib/artworks/catalog.json");
const PUBLIC = path.join(ROOT, "public");
const dryRun = process.argv.includes("--dry-run");

const CONTENT_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".png": "image/png" };
/** A version's files never change: browsers and CDNs may keep them a year, as for approved works. */
const CACHE_CONTROL = "31536000";

function fail(message) {
  console.error(`import:supabase: ${message}`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) fail("set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (in .env.local or the environment).");
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const { artworks } = JSON.parse(await readFile(CATALOG, "utf8"));

/** A picture of the catalog (a path like /artworks/abc123.jpg) and where it goes. */
async function picture(publicPath, folder, name) {
  const ext = path.extname(publicPath).toLowerCase();
  const contentType = CONTENT_TYPES[ext];
  if (!contentType) fail(`${publicPath}: unexpected file type`);
  return { body: await readFile(path.join(PUBLIC, publicPath)), contentType, path: `${folder}/${name}${ext}` };
}

/** Longest side of a public process photo: as src/lib/admin/pictures/images.ts makes them (DISPLAY_SIDE). */
const PROCESS_SIDE = 2000;

/** A work's process photos, without the finished picture the catalog lists last: private JPEG and public WebP. */
async function processPhotos(work) {
  const steps = (work.processFrames ?? []).filter((frame) => frame !== work.imageUrl);
  return Promise.all(
    steps.map(async (frame, i) => {
      const photo = sharp(await readFile(path.join(PUBLIC, frame))).rotate();
      const [original, shown] = await Promise.all([
        photo.clone().jpeg({ quality: 90 }).toBuffer(),
        photo
          .clone()
          .resize(PROCESS_SIDE, PROCESS_SIDE, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer(),
      ]);
      return {
        original: { body: original, contentType: "image/jpeg", path: `catalog/${work.code}/process-${i + 1}.jpg` },
        shown: { body: shown, contentType: "image/webp", path: `${work.code}/v1/process-${i + 1}.webp` },
      };
    }),
  );
}

async function upload(bucket, file) {
  const { error } = await db.storage
    .from(bucket)
    .upload(file.path, file.body, { contentType: file.contentType, cacheControl: CACHE_CONTROL, upsert: true });
  if (error) throw new Error(`upload ${bucket}/${file.path}: ${error.message}`);
}

async function importWork(work) {
  const shown = work.status === "approved";
  const display = await picture(work.imageUrl, `${work.code}/v1`, "display");
  const texture = work.textureUrl ? await picture(work.textureUrl, `${work.code}/v1`, "texture") : null;
  const share = work.shareImageUrl ? await picture(work.shareImageUrl, `${work.code}/v1`, "share") : null;
  const original = { ...display, path: `catalog/${work.code}/original${path.extname(display.path)}` };
  const steps = await processPhotos(work);

  for (const file of [original, ...steps.map((p) => p.original)]) await upload("originals", file);
  // A hidden or removed work has no public pictures, as after an admin hides one.
  if (shown) {
    for (const file of [display, texture, share, ...steps.map((p) => p.shown)]) if (file) await upload("artworks", file);
  }

  const { data: row, error } = await db
    .from("artworks")
    .insert({
      code: work.code,
      owner_id: null,
      artist_name: work.artistName,
      title: work.title,
      theme: work.theme,
      medium: work.medium ?? null,
      fandom: work.fandom ?? null,
      description: work.description ?? null,
      description_en: work.descriptionEn ?? null,
      status: work.status,
      original_path: original.path,
      image_width: work.imageWidth,
      image_height: work.imageHeight,
      image_version: 1,
      display_path: shown ? display.path : null,
      texture_path: shown ? (texture?.path ?? null) : null,
      share_path: shown ? (share?.path ?? null) : null,
      process_steps: steps.length,
      created_at: work.createdAt,
      submitted_at: work.createdAt,
      approved_at: work.createdAt,
    })
    .select("id")
    .single();
  if (error) throw new Error(`insert ${work.code}: ${error.message}`);

  const note = work.drive?.id ? `drive:${work.drive.id}` : null;
  const { error: logError } = await db.from("audit_log").insert({ action: "import", artwork_id: row.id, note });
  if (logError) console.warn(`  ${work.code}: imported, but not logged (${logError.message})`);
}

const { data: existing, error: readError } = await db
  .from("artworks")
  .select("code")
  .in(
    "code",
    artworks.map((a) => a.code),
  );
if (readError) fail(`could not read artworks (has supabase/schema.sql been run?): ${readError.message}`);
const have = new Set(existing.map((r) => r.code));
const todo = artworks.filter((a) => !have.has(a.code));
console.log(
  `${artworks.length} works in catalog.json: ${have.size} already in the database, ${todo.length} to import.`,
);

if (dryRun) {
  for (const w of todo) console.log(`  would import ${w.code}  ${w.status.padEnd(8)} ${w.title}`);
  process.exit(0);
}

let failed = 0;
for (const work of todo) {
  try {
    await importWork(work);
    console.log(`  imported ${work.code}  ${work.title}`);
  } catch (e) {
    failed++;
    console.error(`  failed   ${work.code}: ${e instanceof Error ? e.message : e}`);
  }
}

// As visitors read it: every catalog work is there, approved ones with their pictures and process photos.
const anon = await db.rpc("list_public_artworks");
if (anon.error) fail(`could not check the result: ${anon.error.message}`);
const listed = new Map(anon.data.map((r) => [r.code, r]));
// A work imported on an earlier run may have been hidden by an admin since: only this run's need their pictures.
const imported = new Set(todo.map((a) => a.code));
const missing = artworks.filter((a) => {
  const r = listed.get(a.code);
  const steps = (a.processFrames ?? []).filter((frame) => frame !== a.imageUrl).length;
  return !r || (imported.has(a.code) && a.status === "approved" && (!r.display_path || r.process_steps !== steps));
});
if (failed > 0 || missing.length > 0) {
  fail(`${failed} failed; not in the database as expected: ${missing.map((a) => a.code).join(", ") || "none"}.`);
}
console.log(`Done: all ${artworks.length} works of catalog.json are in the database.`);

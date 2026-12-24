#!/usr/bin/env node
/**
 * Copies the works of src/lib/artworks/sample.json into Supabase (DB.6): one row in `artworks` per work, with the same
 * 6-character code, so printed QR codes keep working, and its pictures in Storage; and its tour, if the project has
 * none saved yet. sample.json holds the first 37 works of the exhibition's Google Drive folder, so a new project starts
 * from them; works added to that folder later go straight into the database (`npm run import:drive`).
 *
 *   npm run import:supabase              # import the works not in the database yet
 *   npm run import:supabase -- --dry-run # list what would be imported, write nothing
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (from .env.local, or the environment), and supabase/schema.sql
 * run first. Run it again any time: a code already in the database is skipped, never overwritten, because admins
 * change imported works there afterwards (hide, edit, show again); likewise a saved tour is never replaced. With
 * Supabase configured the site shows only what the database holds (src/lib/artworks/repository.ts).
 *
 * Per work, from its files in public/artworks/:
 *   artworks bucket  <code>/v1/display.<ext>, texture.<ext>, share.<ext>   the public pictures, as an approval makes
 *   originals bucket catalog/<code>/original.<ext>                         the display picture, kept as the original
 *                                                                          that "show again" remakes the pictures from
 *   and its drawing-process photos (processFrames before the picture itself, QV.4) as an approval leaves them:
 *   originals bucket catalog/<code>/process-<k>.jpg, artworks bucket <code>/v1/process-<k>.webp, process_steps = k
 * then the row: approved (or the sample's status), no owner, artist_name from the sample, approved_at = createdAt,
 * and an audit_log line `import` with the Drive file id. Files are uploaded before the row is written, so a failure
 * half-way leaves no row pointing at missing pictures, and the next run tries that work again.
 *
 * Checks at the end that every work of the sample is in the database, as visitors read it (list_public_artworks):
 * exits with an error otherwise.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { readAll } from "../src/lib/supabase/read-all.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SAMPLE = path.join(ROOT, "src/lib/artworks/sample.json");
const PUBLIC = path.join(ROOT, "public");
const args = process.argv.slice(2);
// `npm run import:supabase --dry-run`, without the `--` before it: npm keeps the option for itself.
const dryRun = args.includes("--dry-run") || process.env.npm_config_dry_run === "true";

const CONTENT_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".png": "image/png" };
/** A version's files never change: browsers and CDNs may keep them a year, as for approved works. */
const CACHE_CONTROL = "31536000";
/** The site's one tour (src/lib/artworks/tours.ts). */
const MAIN_TOUR_ID = "main";

function fail(message) {
  console.error(`import:supabase: ${message}`);
  process.exit(1);
}

// Without arguments it writes, so one it does not know (a mistyped --dry-run) must not be passed over.
const unknown = args.find((arg) => arg !== "--dry-run");
if (unknown) fail(`unknown argument "${unknown}": the only one is --dry-run.`);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) fail("set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (in .env.local or the environment).");
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const { artworks, tour } = JSON.parse(await readFile(SAMPLE, "utf8"));

/** A picture of the sample (a path like /artworks/abc123.jpg) and where it goes. */
async function picture(publicPath, folder, name) {
  const ext = path.extname(publicPath).toLowerCase();
  const contentType = CONTENT_TYPES[ext];
  if (!contentType) fail(`${publicPath}: unexpected file type`);
  return { body: await readFile(path.join(PUBLIC, publicPath)), contentType, path: `${folder}/${name}${ext}` };
}

/** Longest side of a public process photo: as src/lib/admin/pictures/images.ts makes them (DISPLAY_SIDE). */
const PROCESS_SIDE = 2000;

/** A work's process photos, without the finished picture the sample lists last: private JPEG and public WebP. */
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
  `${artworks.length} works in sample.json: ${have.size} already in the database, ${todo.length} to import.`,
);

const saved = await db.from("tours").select("id").eq("id", MAIN_TOUR_ID).maybeSingle();
if (saved.error) fail(`could not read tours: ${saved.error.message}`);
const tourTodo = !saved.data;
console.log(tourTodo ? "No tour saved: the sample's will be." : "A tour is saved: kept as it is.");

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

// After the works, so every stop is a work in the database. Never over one saved meanwhile (on conflict: nothing).
if (tourTodo) {
  const { error } = await db.from("tours").upsert(
    {
      id: MAIN_TOUR_ID,
      title: tour.title,
      intro: tour.intro ?? null,
      title_en: tour.titleEn ?? null,
      intro_en: tour.introEn ?? null,
      stops: tour.stops.map((s) => ({ code: s.code, note: s.note ?? null, note_en: s.noteEn ?? null })),
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) fail(`could not save the tour: ${error.message}`);
  console.log(`  saved the tour (${tour.stops.length} stops)`);
}

// As visitors read it: every sample work is there, approved ones with their pictures and process photos.
const anon = await readAll((from, to) => db.rpc("list_public_artworks").order("code").range(from, to));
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
console.log(`Done: all ${artworks.length} works of sample.json are in the database.`);

/**
 * M13 (DB.7): puts the files of a Storage backup (made by scripts/backup-storage.mts, after decrypting and unpacking
 * the artifact: docs/DATABASE.md) back into a project's buckets, with their original content type.
 *
 *   npm run restore:storage -- storage-backup          # dry run: what would be uploaded, to which project
 *   npm run restore:storage -- storage-backup --yes    # upload
 *
 * Uploads to the project of NEXT_PUBLIC_SUPABASE_URL with SUPABASE_SECRET_KEY (from .env.local, or the environment):
 * check the project the dry run names before adding --yes. Never overwrites: a file already in the bucket is skipped,
 * so running it twice, or on a project that lost only some files, is safe. Buckets must exist first (schema.sql makes
 * them). Run it after the database restore: only files the database still uses go back, never those of a work removed or
 * an account deleted since the backup (restorable() in src/lib/backup/storage.ts), and an empty database is refused.
 */
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheSeconds, localPath, restorable, summarize, type Kept, type Manifest } from "../src/lib/backup/storage.ts";

const args = process.argv.slice(2);
const apply = args.includes("--yes");
const folder = args.find((a) => !a.startsWith("-"));
if (!folder) {
  console.error("Usage: npm run restore:storage -- <unpacked backup folder> [--yes]");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY is not set. Nothing was uploaded.");
  process.exit(1);
}

const root = path.resolve(folder);
const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8")) as Manifest;
const target = new URL(url).host;
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/** Every row of a table: the API answers at most 1000 at a time. */
async function readAll<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order(orderBy)
      .range(rows.length, rows.length + 999);
    if (error) {
      console.error(`Could not read ${table} in ${target}: ${error.message}. Nothing was uploaded.`);
      process.exit(1);
    }
    rows.push(...(data as T[]));
    if (data.length < 1000) return rows;
  }
}

const works = await readAll<Kept["works"][number]>(
  "artworks",
  "id, code, owner_id, status, original_path, display_path",
  "id",
);
if (works.length === 0) {
  console.error(`${target} has no works yet: restore the database first (docs/DATABASE.md). Nothing was uploaded.`);
  process.exit(1);
}
const profiles = await readAll<{ id: string; status: string }>("profiles", "id, status", "id");
const narrations = await readAll<{ audio_path: string | null }>("narrations", "code, audio_path", "code");
const files = restorable(manifest.files, {
  works,
  lockedOwners: new Set(profiles.filter((p) => p.status === "locked").map((p) => p.id)),
  narrationAudio: new Set(narrations.flatMap((n) => n.audio_path ?? [])),
});

console.log(`Backup of ${manifest.project}, made ${manifest.createdAt}, into ${target}:`);
for (const row of summarize(files)) {
  console.log(`  ${row.bucket}: ${row.files} files, ${(row.bytes / 1048576).toFixed(1)} MB`);
}
console.log(`  left out, no longer used by this database: ${manifest.files.length - files.length} files`);
if (!apply) {
  console.log("Dry run: nothing was uploaded. Add --yes to upload.");
  process.exit(0);
}

const { data: bucketList, error: bucketError } = await supabase.storage.listBuckets();
if (bucketError) {
  console.error(`Could not list the buckets: ${bucketError.message}`);
  process.exit(1);
}
const missing = [...new Set(files.map((f) => f.bucket))].filter((b) => !bucketList.some((x) => x.id === b));
if (missing.length) {
  console.error(`Bucket ${missing.join(", ")} does not exist in ${target}: run supabase/schema.sql first.`);
  process.exit(1);
}

let uploaded = 0;
let skipped = 0;
let failed = 0;
for (const file of files) {
  let body: Buffer;
  try {
    body = await readFile(path.join(root, localPath(file)));
  } catch (e) {
    // A backup that was not complete, or a damaged folder: the other files still go back.
    failed += 1;
    console.error(`Could not read ${file.bucket}/${file.path} in the backup: ${e instanceof Error ? e.message : e}`);
    continue;
  }
  const { error } = await supabase.storage
    .from(file.bucket)
    .upload(file.path, body, { contentType: file.contentType, cacheControl: cacheSeconds(file), upsert: false });
  if (!error) uploaded += 1;
  // Already there: keep the file the project has.
  else if (/exists|duplicate/i.test(error.message)) skipped += 1;
  else {
    failed += 1;
    console.error(`Could not upload ${file.bucket}/${file.path}: ${error.message}`);
  }
}
console.log(`Uploaded ${uploaded}, already there ${skipped}, failed ${failed}.`);
if (failed) process.exit(1);

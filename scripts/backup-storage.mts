/**
 * M13 (DB.7): downloads every file of every Storage bucket of the real project into a folder, with a manifest.json
 * listing each file's bucket, path, size and type. The nightly workflow (.github/workflows/backup.yml) then packs the
 * folder, encrypts it and keeps it as an artifact; restoring is scripts/restore-storage.mts (docs/DATABASE.md).
 *
 *   npm run backup:storage                     # into ./storage-backup (ignored by git)
 *   npm run backup:storage -- some/folder      # into another folder
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (from .env.local, or the environment). The secret key could
 * also write and delete: this script only lists and downloads. Every bucket is read, so a bucket added later is backed
 * up without changing anything here. The folder holds students' unapproved pictures and voice recordings: never commit
 * it, and delete it once it has been packed.
 *
 * Exits with an error, so the workflow run shows red, when a required bucket is missing or empty (wrong project or
 * key) or a file could not be downloaded, tried twice. One deleted between the listing and its download is left out:
 * the manifest lists what is in the folder.
 */
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  backupProblem,
  listFiles,
  localPath,
  PAGE_SIZE,
  stillStored,
  summarize,
  type ListPage,
  type Manifest,
  type StoredFile,
} from "../src/lib/backup/storage.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY is not set. Nothing was downloaded.");
  process.exit(1);
}
const out = path.resolve(process.argv[2] ?? "storage-backup");
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: bucketList, error: bucketError } = await supabase.storage.listBuckets();
if (bucketError) {
  console.error(`Could not list the buckets: ${bucketError.message}`);
  process.exit(1);
}
const buckets = bucketList.map((b) => b.id).sort();

const pagesOf =
  (bucket: string): ListPage =>
  async (prefix, offset) => {
    const { data, error } = await supabase.storage
      .from(bucket)
      .list(prefix, { limit: PAGE_SIZE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`Could not list ${bucket}/${prefix}: ${error.message}`);
    return data;
  };

const listed: StoredFile[] = [];
for (const bucket of buckets) listed.push(...(await listFiles(bucket, pagesOf(bucket))));

/** The file's bytes, tried twice; null when it was deleted since the listing. */
async function download(file: StoredFile): Promise<Buffer | null> {
  for (let attempt = 1; ; attempt++) {
    const { data, error } = await supabase.storage.from(file.bucket).download(file.path);
    if (data) return Buffer.from(await data.arrayBuffer());
    if (!(await stillStored(file, pagesOf(file.bucket)))) return null;
    if (attempt === 2) throw new Error(error?.message ?? "no data");
  }
}

const files: StoredFile[] = [];
let failed = 0;
let gone = 0;
// A few downloads at a time: quick for a few hundred files, gentle on the free plan.
const CONCURRENCY = 6;
for (let i = 0; i < listed.length; i += CONCURRENCY) {
  await Promise.all(
    listed.slice(i, i + CONCURRENCY).map(async (file) => {
      try {
        const bytes = await download(file);
        if (!bytes) {
          gone += 1;
          return;
        }
        const target = path.join(out, localPath(file));
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, bytes);
        files.push(file);
      } catch (e) {
        failed += 1;
        console.error(`Could not download ${file.bucket}/${file.path}: ${e instanceof Error ? e.message : e}`);
      }
    }),
  );
}

// Downloads end in any order: the manifest keeps the listing's.
const order = new Map(listed.map((file, i) => [file, i]));
files.sort((a, b) => order.get(a)! - order.get(b)!);
const manifest: Manifest = { createdAt: new Date().toISOString(), project: new URL(url).host, buckets, files };
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2));

for (const row of summarize(files)) {
  console.log(`${row.bucket}: ${row.files} files, ${(row.bytes / 1048576).toFixed(1)} MB`);
}
for (const bucket of buckets.filter((b) => !files.some((f) => f.bucket === b))) console.log(`${bucket}: empty`);

if (gone) console.log(`Deleted while the backup ran, left out: ${gone} files`);

const problem = backupProblem(buckets, files, failed);
if (problem) {
  console.error(`The Storage backup is not complete: ${problem}.`);
  process.exit(1);
}
console.log(`Storage backup: ${files.length} files in ${out}`);

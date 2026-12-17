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
 * key) or a file could not be downloaded.
 */
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  backupProblem,
  listFiles,
  localPath,
  PAGE_SIZE,
  summarize,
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

const files: StoredFile[] = [];
for (const bucket of buckets) {
  files.push(
    ...(await listFiles(bucket, async (prefix, offset) => {
      const { data, error } = await supabase.storage
        .from(bucket)
        .list(prefix, { limit: PAGE_SIZE, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`Could not list ${bucket}/${prefix}: ${error.message}`);
      return data;
    })),
  );
}

let failed = 0;
// A few downloads at a time: quick for a few hundred files, gentle on the free plan.
const CONCURRENCY = 6;
for (let i = 0; i < files.length; i += CONCURRENCY) {
  await Promise.all(
    files.slice(i, i + CONCURRENCY).map(async (file) => {
      const { data, error } = await supabase.storage.from(file.bucket).download(file.path);
      if (error || !data) {
        failed += 1;
        console.error(`Could not download ${file.bucket}/${file.path}: ${error?.message ?? "no data"}`);
        return;
      }
      const target = path.join(out, localPath(file));
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, Buffer.from(await data.arrayBuffer()));
    }),
  );
}

const manifest: Manifest = { createdAt: new Date().toISOString(), project: new URL(url).host, buckets, files };
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2));

for (const row of summarize(files)) {
  console.log(`${row.bucket}: ${row.files} files, ${(row.bytes / 1048576).toFixed(1)} MB`);
}
for (const bucket of buckets.filter((b) => !files.some((f) => f.bucket === b))) console.log(`${bucket}: empty`);

const problem = backupProblem(buckets, files, failed);
if (problem) {
  console.error(`The Storage backup is not complete: ${problem}.`);
  process.exit(1);
}
console.log(`Storage backup: ${files.length} files in ${out}`);

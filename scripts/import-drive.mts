/**
 * Imports the works added to the exhibition's Google Drive folder straight into Supabase (DB.6 step 2): a row in
 * `artworks` per new image, approved, by "Ẩn danh", with no account, and its pictures in storage, made as an approval
 * makes them (src/lib/artworks/drive-import.ts). Every new work is called "Chưa đặt tên": file names may hold a
 * student's name, and the work is public at once. Admins then give it a title, hide a duplicate and so on at
 * /admin/artworks.
 *
 *   npm run import:drive                      # import the folder's new images
 *   npm run import:drive -- --dry-run         # list what would be imported, write nothing
 *   npm run import:drive -- --folder ID       # another folder (default: the one saved in sample.json)
 *   npm run import:drive -- --rotate abc123=90  # turn an imported work's picture (90, 180 or 270, clockwise)
 *
 * Any other argument stops it before anything is written, as do options without the `--` before them.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (from .env.local, or the environment). The folder must be
 * shared as "anyone with the link can view": it is read through Drive's public folder view, with no API key.
 *
 * Never imports a file twice: a Drive file with an `import` line in audit_log is in already, even if an admin removed
 * its work since. A work whose line is missing (an earlier run stopped half-way) only gets its line. The sample's works (src/lib/artworks/sample.json) are left to `npm run import:supabase`, and the
 * files that sample.json lists under "ignored" (e.g. a duplicate photo) are skipped. A file gone from Drive only gets
 * a warning. Pages show new works once their cache expires (within the hour) or after an admin's next change.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import {
  IMAGE_EXT,
  driveIdOfNote,
  logImport,
  parseFolderView,
  parseImportArgs,
  planImport,
  rotateImportedWork,
  saveImportedWork,
  type DriveFile,
} from "../src/lib/artworks/drive-import.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SAMPLE = path.join(ROOT, "src/lib/artworks/sample.json");
const PAGE = 1000;

function fail(message: string): never {
  console.error(`import:drive: ${message}`);
  process.exit(1);
}

const asked = parseImportArgs(process.argv.slice(2), process.env);
if ("error" in asked) fail(asked.error);
const { dryRun, rotate } = asked;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) fail("set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (in .env.local or the environment).");
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

// ---------- --rotate ----------

if (rotate) {
  const { code, degrees } = rotate;
  if (dryRun) {
    console.log(`would turn ${code} by ${degrees}°`);
    process.exit(0);
  }
  try {
    const { version } = await rotateImportedWork(db, code, degrees);
    console.log(`Turned ${code} by ${degrees}° (pictures v${version}). Pages show it once their cache expires.`);
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
  }
  process.exit(0);
}

// ---------- Drive ----------

async function listFolder(folderId: string) {
  const res = await fetch(`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`);
  if (!res.ok) fail(`could not read folder ${folderId}: HTTP ${res.status}. Is it shared as "anyone with the link"?`);
  return parseFolderView(await res.text());
}

async function crawl(folderId: string, prefix = ""): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  for (const entry of await listFolder(folderId)) {
    const here = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.folder) files.push(...(await crawl(entry.id, here)));
    else if (IMAGE_EXT.test(entry.name)) files.push({ id: entry.id, name: entry.name, path: prefix });
    else console.warn(`  skipped (not a JPG/PNG/WebP image): ${here}`);
  }
  return files;
}

async function download(driveId: string): Promise<Uint8Array> {
  const res = await fetch(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`download ${driveId}: HTTP ${res.status} ${type}`);
  return new Uint8Array(await res.arrayBuffer());
}

// ---------- Database ----------

/** Every row of a query, page by page (PostgREST returns at most 1000 at a time). */
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

async function readAll<T>(query: (from: number, to: number) => Page<T>) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) fail(`could not read the database (has supabase/schema.sql been run?): ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

// ---------- Main ----------

const sample = JSON.parse(await readFile(SAMPLE, "utf8")) as {
  source?: { folderId?: string };
  artworks: { drive?: { id: string } }[];
  ignored?: { id: string }[];
};
const folderId = asked.folder ?? sample.source?.folderId;
if (!folderId) fail("no folder: run with --folder <Drive folder id>.");

console.log(`Reading Drive folder ${folderId}…`);
const files = await crawl(folderId);
console.log(`  ${files.length} images.`);

const [works, logs, themes, mediums] = await Promise.all([
  readAll<{ id: string; code: string; owner_id: string | null }>((a, b) =>
    db.from("artworks").select("id, code, owner_id").order("code").range(a, b),
  ),
  readAll<{ note: string | null; work: { code: string } | { code: string }[] | null }>((a, b) =>
    db
      .from("audit_log")
      .select("note, work:artworks(code)")
      .eq("action", "import")
      .like("note", "drive:%")
      .order("id")
      .range(a, b),
  ),
  readAll<{ id: string }>((a, b) => db.from("themes").select("id").order("id").range(a, b)),
  readAll<{ id: string }>((a, b) => db.from("mediums").select("id").order("id").range(a, b)),
]);

// The work's code, for the warnings below; a deleted work's line keeps its note but loses its link.
const codeOf = (work: (typeof logs)[number]["work"]) => (Array.isArray(work) ? work[0] : work)?.code ?? "(đã xoá)";
const imported = new Map(logs.map((l) => [driveIdOfNote(l.note), codeOf(l.work)]));
const logged = new Set(imported.values());
const inSample = sample.artworks.flatMap((a) => (a.drive ? [a.drive.id] : []));
const plan = planImport({
  files,
  done: new Set([...imported.keys(), ...inSample].filter((id): id is string => id !== null)),
  ignored: new Set((sample.ignored ?? []).map((i) => i.id)),
  taken: new Set(works.map((w) => w.code)),
  unlogged: new Map(works.filter((w) => w.owner_id === null && !logged.has(w.code)).map((w) => [w.code, w.id])),
  themes: new Set(themes.map((t) => t.id)),
  mediums: new Set(mediums.map((m) => m.id)),
  now: new Date(),
});

const seen = new Set(files.map((f) => f.id));
for (const [id, code] of imported) {
  if (id && !seen.has(id)) console.warn(`  no longer on Drive (kept as it is): ${code}`);
}
for (const s of plan.skipped) console.warn(`  skipped (${s.reason}): ${s.file.path}/${s.file.name}`);
console.log(`  ${imported.size} imported before, ${plan.add.length} new.`);
for (const w of plan.add) {
  console.log(`    + ${w.code}  ${w.theme.padEnd(9)} ${w.file.path}/${w.file.name}`);
}
for (const w of plan.unlogged) console.log(`    = ${w.code}  in already, its import line is missing`);
if (dryRun || plan.add.length + plan.unlogged.length === 0) process.exit(0);

let failed = 0;
for (const work of plan.unlogged) {
  try {
    await logImport(db, work);
    console.log(`    ✓ ${work.code} (line written)`);
  } catch (e) {
    failed++;
    console.error(`    ✗ ${e instanceof Error ? e.message : e}`);
  }
}
for (const work of plan.add) {
  try {
    await saveImportedWork(db, work, await download(work.file.id));
    console.log(`    ✓ ${work.code}`);
  } catch (e) {
    failed++;
    console.error(`    ✗ ${work.code} ${work.file.name}: ${e instanceof Error ? e.message : e}`);
  }
}

// As visitors read it: every work imported now is on show with its pictures.
const rows = await readAll<{ code: string; display_path: string | null }>((a, b) =>
  db.rpc("list_public_artworks").order("code").range(a, b),
);
const shown = new Set(rows.filter((r) => r.display_path).map((r) => r.code));
const missing = plan.add.filter((w) => !shown.has(w.code)).map((w) => w.code);
if (failed > 0 || missing.length > 0) {
  fail(`${failed} failed; not on show: ${missing.join(", ") || "none"}. Run again to retry.`);
}
console.log(`Done: ${plan.add.length} new works on show. Give them titles at /admin/artworks; pages update within the hour.`);

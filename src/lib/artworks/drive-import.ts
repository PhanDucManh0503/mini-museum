import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { makePublicImages, publicImagePaths } from "../admin/pictures/images.ts";

/**
 * DB.6 step 2: works added to the exhibition's Google Drive folder go straight into Supabase (`npm run import:drive`,
 * scripts/import-drive.mts), as a row in `artworks` and pictures in storage, made as an approval makes them. Relative
 * imports only: the script runs this file with plain Node.
 *
 * Which Drive files are in already is read from audit_log: each import writes an `import` line with the note
 * `drive:<file id>`, as `npm run import:supabase` did for the sample's works. A work an admin removes keeps its line,
 * so it is never imported again.
 */

export const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
/** As ANONYMOUS_ARTIST in ./schema.ts (not imported: that file needs the app's bundler). */
export const IMPORTED_ARTIST = "Ẩn danh";
const NOTE_PREFIX = "drive:";
const ORIGINALS = "originals";
const PUBLIC = "artworks";
/** A version's files never change: browsers and CDNs may keep them a year, as for approved works. */
const CACHE_CONTROL = "31536000";

export type DriveEntry = { id: string; name: string; folder: boolean };
/** An image in the folder, with its folder path relative to the root ("2D/anime/bút bi xanh"). */
export type DriveFile = { id: string; name: string; path: string };

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .normalize("NFC");

/** The direct children listed by Drive's public folder view (drive.google.com/embeddedfolderview?id=…). */
export function parseFolderView(html: string): DriveEntry[] {
  const re =
    /<div class="flip-entry" id="entry-([\w-]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="flip-entry-title">([^<]*)<\/div>/g;
  return [...html.matchAll(re)].map((m) => ({
    id: m[1],
    name: decode(m[3]).trim(),
    folder: m[2].includes("/drive/folders/"),
  }));
}

// ---------- Folder path → section, medium, fandom ----------

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

// The folder names the exhibition's Drive uses. The ids must be rows of `themes` and `mediums`: planImport skips a
// file whose section or medium the project does not have, so an admin renaming one never breaks the import.
const MEDIUM_BY_FOLDER: Record<string, string> = {
  "but bi xanh": "but-bi-xanh",
  "but bi mau": "but-bi-mau",
  "but bi 10 mau": "but-bi-mau",
  "chi mau": "chi-mau",
  "mau chi": "chi-mau",
  "chi than": "chi-than",
  "mau nuoc": "mau-nuoc",
};
const FANDOM_BY_FOLDER: Record<string, string> = { "honkai star rail": "Honkai: Star Rail" };
/** As `artworks.fandom` in supabase/schema.sql. */
const FANDOM_MAX = 80;
const titleCase = (s: string) => s.replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());

export type Kind = { theme: string; medium?: string; fandom?: string };

/** 2D/anime/<medium>/…, 2D/manga/<medium>/…, 2D/game/<game>/…, Chân dung/<medium>/…; anything else is not a work. */
export function classify(folderPath: string): Kind | null {
  const original = folderPath.split("/");
  const [top = "", group = "", sub = ""] = original.map(plain);
  const kind = (theme: string, medium?: string, fandom?: string): Kind => ({
    theme,
    ...(medium && { medium }),
    ...(fandom && { fandom }),
  });
  if (top === "chan dung") return kind("chan-dung", MEDIUM_BY_FOLDER[group]);
  if (top === "2d" && group === "anime") return kind("anime", MEDIUM_BY_FOLDER[sub]);
  if (top === "2d" && group === "manga") return kind("manga", MEDIUM_BY_FOLDER[sub]);
  if (top === "2d" && group === "game") {
    const game = FANDOM_BY_FOLDER[sub] ?? (original[2] ? titleCase(original[2]) : undefined);
    // Longer than the column takes: left out, for an admin to fill in.
    return kind("game", undefined, game && game.length <= FANDOM_MAX ? game : undefined);
  }
  return null;
}

/**
 * The title of every imported work, until an admin gives it one at /admin/artworks. Never the file name: the work is
 * public at once, and people name files after the student who drew them.
 */
export const IMPORTED_TITLE = "Chưa đặt tên";

/**
 * 6-character code from the Drive file id, the same on every machine; salted until it is not in `taken`, or until it
 * is one of `own`.
 */
export function codeFor(driveId: string, taken: ReadonlySet<string>, own?: { has(code: string): boolean }): string {
  for (let salt = 0; ; salt++) {
    const hash = createHash("sha256")
      .update(salt ? `${driveId}:${salt}` : driveId)
      .digest();
    const code = BigInt(`0x${hash.subarray(0, 8).toString("hex")}`)
      .toString(36)
      .padStart(6, "0")
      .slice(-6);
    if (!taken.has(code) || own?.has(code)) return code;
  }
}

export const importNote = (driveId: string) => `${NOTE_PREFIX}${driveId}`;
export const driveIdOfNote = (note: string | null) =>
  note?.startsWith(NOTE_PREFIX) ? note.slice(NOTE_PREFIX.length) : null;

// ---------- What to import ----------

export type NewWork = Kind & { code: string; title: string; createdAt: string; file: DriveFile };
export type Skipped = { file: DriveFile; reason: string };
/** A work in the database whose `import` line was never written: the run that added it stopped in between. */
export type Unlogged = { id: string; code: string; file: DriveFile };

/**
 * The files of the folder to import, in folder order. Skipped without a word: files imported before (`done`, by Drive
 * id) and files listed as ignored. Skipped with a reason: files outside the folder layout, or whose section or medium
 * the project does not have. Codes avoid every code in `taken`, and each other. `unlogged`: imported works without an
 * `import` line, code → row id; a file whose code is one of them is that work, and only needs its line.
 */
export function planImport(input: {
  files: DriveFile[];
  done: ReadonlySet<string>;
  ignored: ReadonlySet<string>;
  taken: ReadonlySet<string>;
  unlogged: ReadonlyMap<string, string>;
  themes: ReadonlySet<string>;
  mediums: ReadonlySet<string>;
  now: Date;
}): { add: NewWork[]; unlogged: Unlogged[]; skipped: Skipped[] } {
  const taken = new Set(input.taken);
  const add: NewWork[] = [];
  const unlogged: Unlogged[] = [];
  const skipped: Skipped[] = [];
  for (const [i, file] of input.files.entries()) {
    if (input.done.has(file.id) || input.ignored.has(file.id)) continue;
    const code = codeFor(file.id, taken, input.unlogged);
    const id = input.unlogged.get(code);
    if (id !== undefined) {
      unlogged.push({ id, code, file });
      continue;
    }
    const kind = classify(file.path);
    if (!kind) {
      skipped.push({ file, reason: "thư mục không khớp cách chia 2D/… hoặc Chân dung/…" });
    } else if (!input.themes.has(kind.theme)) {
      skipped.push({ file, reason: `project không có khu "${kind.theme}"` });
    } else if (kind.medium && !input.mediums.has(kind.medium)) {
      skipped.push({ file, reason: `project không có chất liệu "${kind.medium}"` });
    } else {
      taken.add(code);
      // One second apart in folder order, so "newest first" keeps the folder's order.
      const createdAt = new Date(input.now.getTime() - i * 1000).toISOString();
      add.push({ ...kind, code, title: IMPORTED_TITLE, createdAt, file });
    }
  }
  return { add, unlogged, skipped };
}

// ---------- What the command was asked ----------

export type ImportArgs = { dryRun: boolean; folder?: string; rotate?: { code: string; degrees: 90 | 180 | 270 } };

/**
 * The arguments of `npm run import:drive`. Anything not understood is an error, never ignored: without arguments the
 * command imports, and an imported work is public at once. That includes options given without npm's `--`, which npm
 * keeps for itself and only tells of in `env` (npm_config_…).
 */
export function parseImportArgs(args: readonly string[], env: Record<string, string | undefined>): ImportArgs | { error: string } {
  if (env.npm_config_rotate !== undefined || env.npm_config_folder !== undefined) {
    return { error: "put -- before the options: npm run import:drive -- --rotate abc123=90" };
  }
  const asked: ImportArgs = { dryRun: env.npm_config_dry_run === "true" };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dry-run") asked.dryRun = true;
    else if (args[i] === "--folder") {
      const folder = args[++i];
      if (!folder || !/^[\w-]+$/.test(folder) || folder.startsWith("--")) {
        return { error: "--folder takes a Drive folder id" };
      }
      asked.folder = folder;
    } else if (args[i] === "--rotate") {
      const m = /^([a-z0-9]{6})=(90|180|270)$/.exec(args[++i] ?? "");
      if (!m) return { error: "--rotate takes <code>=90|180|270, e.g. --rotate abc123=90" };
      asked.rotate = { code: m[1], degrees: Number(m[2]) as 90 | 180 | 270 };
    } else return { error: `unknown argument "${args[i]}": use --dry-run, --folder <id> or --rotate <code>=90|180|270` };
  }
  return asked;
}

// ---------- Writing ----------

type Db = Pick<SupabaseClient, "from" | "storage">;

/** The kept original: turned upright (EXIF), then by `degrees`, re-encoded without any metadata (GPS included). */
export async function uprightOriginal(source: Uint8Array, degrees = 0): Promise<Buffer> {
  let image = sharp(await sharp(source).rotate().toBuffer());
  if (degrees) image = image.rotate(degrees);
  return image.jpeg({ quality: 92 }).toBuffer();
}

async function upload(db: Db, bucket: string, path: string, body: Buffer, contentType: string) {
  const { error } = await db.storage
    .from(bucket)
    .upload(path, body, { contentType, cacheControl: CACHE_CONTROL, upsert: true });
  if (error) throw new Error(`upload ${bucket}/${path}: ${error.message}`);
}

/** Uploads version `version` of a work's public pictures, made from its original as an approval makes them. */
async function uploadPublic(db: Db, code: string, version: number, original: Buffer) {
  const images = await makePublicImages(original);
  const paths = publicImagePaths(code, version);
  await upload(db, PUBLIC, paths.display, images.display, "image/webp");
  await upload(db, PUBLIC, paths.texture, images.texture, "image/webp");
  await upload(db, PUBLIC, paths.share, images.share, "image/jpeg");
  return { paths, width: images.width, height: images.height };
}

/**
 * One new work on show: its original and public pictures first, then its row and its audit_log line. When the row
 * cannot be written its files are deleted again, unless the row is there after all (the answer was lost). A row whose
 * line could not be written stays: the next run finds it by its code and writes the line (planImport's `unlogged`).
 */
export async function saveImportedWork(db: Db, work: NewWork, source: Uint8Array): Promise<void> {
  const original = await uprightOriginal(source);
  const originalPath = `catalog/${work.code}/original.jpg`;
  await upload(db, ORIGINALS, originalPath, original, "image/jpeg");
  const shown = await uploadPublic(db, work.code, 1, original);

  const { data: row, error } = await db
    .from("artworks")
    .insert({
      code: work.code,
      owner_id: null,
      artist_name: IMPORTED_ARTIST,
      title: work.title,
      theme: work.theme,
      medium: work.medium ?? null,
      fandom: work.fandom ?? null,
      status: "approved",
      original_path: originalPath,
      image_width: shown.width,
      image_height: shown.height,
      image_version: 1,
      display_path: shown.paths.display,
      texture_path: shown.paths.texture,
      share_path: shown.paths.share,
      process_steps: 0,
      created_at: work.createdAt,
      submitted_at: work.createdAt,
      approved_at: work.createdAt,
    })
    .select("id")
    .single();
  if (error || !row) {
    const there = await db.from("artworks").select("id").eq("code", work.code).maybeSingle();
    if (!there.error && !there.data) await removeUnused(db, [originalPath], Object.values(shown.paths));
    throw new Error(`insert ${work.code}: ${error?.message ?? "no row"}`);
  }
  await logImport(db, { id: row.id, code: work.code, file: work.file });
}

/** Writes a work's `import` line, which says its Drive file is in. */
export async function logImport(db: Pick<Db, "from">, { id, code, file }: Unlogged): Promise<void> {
  const { error } = await db.from("audit_log").insert({ action: "import", artwork_id: id, note: importNote(file.id) });
  if (error) throw new Error(`audit_log ${code}: ${error.message} (the work is in; run again to write its line)`);
}

/** Deletes files no row points to. A failure is only told: they are not in use, and the original is private. */
async function removeUnused(db: Db, originals: string[], pictures: string[]) {
  for (const [bucket, paths] of [[ORIGINALS, originals], [PUBLIC, pictures]] as const) {
    if (paths.length === 0) continue;
    const { error } = await db.storage.from(bucket).remove(paths);
    if (error) console.warn(`  unused files not removed from ${bucket}: ${paths.join(", ")} (${error.message})`);
  }
}

/**
 * Turns a work imported from Drive by `degrees` (a photo taken sideways): the turned original is a new file, and if the
 * work is on show its public pictures are made again as the next version. The row is pointed at all of them in one
 * update at the end, and only then is the old original removed: a failure before that changes nothing, so running it
 * again never turns the picture twice. A work an admin changed meanwhile (hidden, removed, a new picture) is left as it
 * is now, and the files made for it are deleted. Not for students' works, nor for works with
 * drawing-process photos, which are aligned onto the picture as it is.
 */
export async function rotateImportedWork(db: Db, code: string, degrees: 90 | 180 | 270): Promise<{ version: number }> {
  const { data: work, error } = await db
    .from("artworks")
    .select("id, owner_id, status, original_path, image_version, process_steps")
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error(`read ${code}: ${error.message}`);
  if (!work) throw new Error(`không có tranh ${code}`);
  if (work.owner_id !== null || !work.original_path?.startsWith("catalog/")) {
    throw new Error(`${code} không phải tranh nhập từ Drive`);
  }
  if (work.process_steps > 0) throw new Error(`${code} có ảnh quá trình vẽ, xoay ảnh tranh sẽ lệch với chúng`);

  const { data: file, error: downloadError } = await db.storage.from(ORIGINALS).download(work.original_path);
  if (downloadError || !file) throw new Error(`download ${work.original_path}: ${downloadError?.message ?? "no file"}`);
  const original = await uprightOriginal(new Uint8Array(await file.arrayBuffer()), degrees);
  const originalPath = turnedPath(work.original_path);
  await upload(db, ORIGINALS, originalPath, original, "image/jpeg");

  const { width = 0, height = 0 } = await sharp(original).metadata();
  // A hidden work gets new public pictures from this original when it is shown again (src/lib/admin/pictures).
  const update: Record<string, unknown> =
    work.status === "approved" ? await newVersion(db, code, work.image_version + 1, original) : {};
  const { data: saved, error: saveError } = await db
    .from("artworks")
    .update({ original_path: originalPath, image_width: width, image_height: height, ...update })
    .eq("id", work.id)
    .eq("status", work.status)
    .eq("image_version", work.image_version)
    .eq("original_path", work.original_path)
    .select("id");
  if (saveError) throw new Error(`update ${code}: ${saveError.message}`);
  if (saved.length === 0) {
    const now = await db.from("artworks").select("original_path, image_version").eq("id", work.id).maybeSingle();
    if (!now.error) {
      // Pictures made meanwhile for the same version have the same names: those are in use.
      const mine = (path: unknown): path is string => typeof path === "string";
      const unused = (now.data?.image_version ?? 0) <= work.image_version;
      await removeUnused(
        db,
        now.data?.original_path === originalPath ? [] : [originalPath],
        unused ? [update.display_path, update.texture_path, update.share_path].filter(mine) : [],
      );
    }
    throw new Error(`${code} vừa được thay đổi ở nơi khác, chưa xoay: xem lại tranh rồi chạy lại`);
  }
  const { error: removeError } = await db.storage.from(ORIGINALS).remove([work.original_path]);
  if (removeError) console.warn(`  ${code}: old original not removed (${removeError.message})`);
  return { version: (update.image_version as number | undefined) ?? work.image_version };
}

/** Where the original goes once turned, in the same folder: original.jpg → original-r1.jpg → original-r2.jpg. */
function turnedPath(path: string): string {
  const turns = Number(/-r(\d+)\.jpg$/.exec(path)?.[1] ?? 0);
  return `${path.slice(0, path.lastIndexOf("/"))}/original-r${turns + 1}.jpg`;
}

async function newVersion(db: Db, code: string, version: number, original: Buffer) {
  const shown = await uploadPublic(db, code, version, original);
  return {
    image_version: version,
    image_width: shown.width,
    image_height: shown.height,
    display_path: shown.paths.display,
    texture_path: shown.paths.texture,
    share_path: shown.paths.share,
  };
}

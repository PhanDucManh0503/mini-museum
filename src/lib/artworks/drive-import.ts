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
    return kind("game", undefined, FANDOM_BY_FOLDER[sub] ?? (original[2] ? titleCase(original[2]) : undefined));
  }
  return null;
}

/** A first title from the file name; admins edit it at /admin/artworks. Phone exports get a placeholder. */
export function titleFromFile(name: string): string {
  const base = name.replace(IMAGE_EXT, "").trim();
  if (/^\d{10,}_/.test(base)) return "Chưa đặt tên";
  if (base === base.toUpperCase()) return base.charAt(0) + base.slice(1).toLowerCase();
  return /[^\x00-\x7F]/.test(base) ? base.charAt(0).toUpperCase() + base.slice(1) : titleCase(base);
}

/** 6-character code from the Drive file id, the same on every machine; salted until it is not in `taken`. */
export function codeFor(driveId: string, taken: ReadonlySet<string>): string {
  for (let salt = 0; ; salt++) {
    const hash = createHash("sha256")
      .update(salt ? `${driveId}:${salt}` : driveId)
      .digest();
    const code = BigInt(`0x${hash.subarray(0, 8).toString("hex")}`)
      .toString(36)
      .padStart(6, "0")
      .slice(-6);
    if (!taken.has(code)) return code;
  }
}

export const importNote = (driveId: string) => `${NOTE_PREFIX}${driveId}`;
export const driveIdOfNote = (note: string | null) =>
  note?.startsWith(NOTE_PREFIX) ? note.slice(NOTE_PREFIX.length) : null;

// ---------- What to import ----------

export type NewWork = Kind & { code: string; title: string; createdAt: string; file: DriveFile };
export type Skipped = { file: DriveFile; reason: string };

/**
 * The files of the folder to import, in folder order. Skipped without a word: files imported before (`done`, by Drive
 * id) and files listed as ignored. Skipped with a reason: files outside the folder layout, or whose section or medium
 * the project does not have. Codes avoid every code in `taken`, and each other.
 */
export function planImport(input: {
  files: DriveFile[];
  done: ReadonlySet<string>;
  ignored: ReadonlySet<string>;
  taken: ReadonlySet<string>;
  themes: ReadonlySet<string>;
  mediums: ReadonlySet<string>;
  now: Date;
}): { add: NewWork[]; skipped: Skipped[] } {
  const taken = new Set(input.taken);
  const add: NewWork[] = [];
  const skipped: Skipped[] = [];
  for (const [i, file] of input.files.entries()) {
    if (input.done.has(file.id) || input.ignored.has(file.id)) continue;
    const kind = classify(file.path);
    if (!kind) {
      skipped.push({ file, reason: "thư mục không khớp cách chia 2D/… hoặc Chân dung/…" });
    } else if (!input.themes.has(kind.theme)) {
      skipped.push({ file, reason: `project không có khu "${kind.theme}"` });
    } else if (kind.medium && !input.mediums.has(kind.medium)) {
      skipped.push({ file, reason: `project không có chất liệu "${kind.medium}"` });
    } else {
      const code = codeFor(file.id, taken);
      taken.add(code);
      // One second apart in folder order, so "newest first" keeps the folder's order.
      const createdAt = new Date(input.now.getTime() - i * 1000).toISOString();
      add.push({ ...kind, code, title: titleFromFile(file.name), createdAt, file });
    }
  }
  return { add, skipped };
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
 * One new work on show: its original and public pictures first, then its row and its audit_log line. A failure
 * half-way leaves no row (a row without its `import` line is deleted again, or the next run would import the file a
 * second time under another code); the next run uploads the same paths again.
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
  if (error || !row) throw new Error(`insert ${work.code}: ${error?.message ?? "no row"}`);

  const note = importNote(work.file.id);
  const log = await db.from("audit_log").insert({ action: "import", artwork_id: row.id, note });
  if (log.error) {
    await db.from("artworks").delete().eq("id", row.id);
    throw new Error(`audit_log ${work.code}: ${log.error.message}`);
  }
}

/**
 * Turns a work imported from Drive by `degrees` (a photo taken sideways): the turned original is a new file, and if the
 * work is on show its public pictures are made again as the next version. The row is pointed at all of them in one
 * update at the end, and only then is the old original removed: a failure before that changes nothing, so running it
 * again never turns the picture twice. Not for students' works, nor for works with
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
  const { error: saveError } = await db
    .from("artworks")
    .update({ original_path: originalPath, image_width: width, image_height: height, ...update })
    .eq("id", work.id);
  if (saveError) throw new Error(`update ${code}: ${saveError.message}`);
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

#!/usr/bin/env node
/**
 * Import artworks from a public Google Drive folder into src/lib/artworks/sample.json and public/artworks/.
 *
 *   npm run import:drive                 # re-read the folder saved in sample.json, add new files, make missing images
 *   npm run import:drive -- --folder ID  # first import, or switch to another folder
 *   npm run import:drive -- --force      # rebuild every image (after changing `rotate` or the sizes below)
 *   npm run import:drive -- --dry-run    # list what would change, write nothing
 *
 * The folder must be shared as "anyone with the link can view". It is read through Drive's public folder view, so
 * no API key is needed; see docs/IMAGE-STORAGE.md (Nhập từ Google Drive) for the longer-term plan with a service account.
 *
 * Folder layout → fields (see `classify`):
 *   2D/anime/<chất liệu>/…, 2D/manga/<kiểu>/…, 2D/game/<tên game>/…, Chân dung/<chất liệu>/…
 *
 * sample.json is meant to be edited by hand (title, artistName, description, rotate, status). Re-running the script
 * never overwrites those fields: it only adds new files and (re)creates images. Files listed under "ignored" are skipped.
 *
 * Images: the original is downloaded once into .cache/drive/ (not committed). From it the script writes, without any
 * metadata (EXIF/GPS is dropped):
 *   public/artworks/<code>.webp      display image, longest side 2000 px
 *   public/artworks/tex/<code>.webp  3D wall texture, longest side 1024 px
 * then runs scripts/build-images.mjs for the link-preview JPGs.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG = path.join(ROOT, "src/lib/artworks/sample.json");
const CACHE = path.join(ROOT, ".cache/drive");
const OUT = path.join(ROOT, "public/artworks");
const DISPLAY_MAX = 2000;
const TEXTURE_MAX = 1024;
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const CONCURRENCY = 4;

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const force = flag("--force");
const dryRun = flag("--dry-run");

// ---------- Drive (public folder view) ----------

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .normalize("NFC");

/** Direct children of a public folder: [{ id, name, folder }]. */
async function listFolder(folderId) {
  const res = await fetch(`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`);
  if (!res.ok) throw new Error(`Không đọc được thư mục ${folderId}: HTTP ${res.status}. Thư mục đã chia sẻ "ai có link" chưa?`);
  const html = await res.text();
  const entries = [];
  const re = /<div class="flip-entry" id="entry-([\w-]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="flip-entry-title">([^<]*)<\/div>/g;
  for (const m of html.matchAll(re)) {
    entries.push({ id: m[1], name: decode(m[3]).trim(), folder: m[2].includes("/drive/folders/") });
  }
  return entries;
}

/** Every image under the folder, with its folder path relative to the root ("2D/anime/bút bi xanh"). */
async function crawl(folderId, prefix = "") {
  const files = [];
  for (const entry of await listFolder(folderId)) {
    const here = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.folder) files.push(...(await crawl(entry.id, here)));
    else if (IMAGE_EXT.test(entry.name)) files.push({ id: entry.id, name: entry.name, path: prefix });
    else console.warn(`  bỏ qua (không phải ảnh JPG/PNG/WebP): ${here}`);
  }
  return files;
}

async function download(driveId) {
  const file = path.join(CACHE, `${driveId}.bin`);
  if (existsSync(file)) return readFile(file);
  const res = await fetch(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`tải ${driveId} thất bại: HTTP ${res.status} ${type}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, buf);
  return buf;
}

// ---------- Folder path → theme, medium, fandom ----------
// The section ids below must be sections in sample.json ("sections"; sample.ts checks at build).

const plain = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

const MEDIUM_BY_FOLDER = {
  "but bi xanh": "but-bi-xanh",
  "but bi mau": "but-bi-mau",
  "but bi 10 mau": "but-bi-mau",
  "chi mau": "chi-mau",
  "mau chi": "chi-mau",
  "chi than": "chi-than",
  "mau nuoc": "mau-nuoc",
};
const FANDOM_BY_FOLDER = { "honkai star rail": "Honkai: Star Rail" };
const titleCase = (s) => s.replace(/(^|\s)(\p{L})/gu, (_, sp, c) => sp + c.toUpperCase());

function classify(folderPath) {
  const [top = "", group = "", sub = ""] = folderPath.split("/").map(plain);
  const original = folderPath.split("/");
  if (top === "chan dung") return { theme: "chan-dung", medium: MEDIUM_BY_FOLDER[group] };
  if (top === "2d" && group === "anime") return { theme: "anime", medium: MEDIUM_BY_FOLDER[sub] };
  if (top === "2d" && group === "manga") return { theme: "manga", medium: MEDIUM_BY_FOLDER[sub] };
  if (top === "2d" && group === "game") return { theme: "game", fandom: FANDOM_BY_FOLDER[sub] ?? (original[2] ? titleCase(original[2]) : undefined) };
  return null;
}

/** A first title from the file name; edit it in sample.json. Phone exports ("1796890791427_…") get a placeholder. */
function titleFromFile(name) {
  const base = name.replace(IMAGE_EXT, "").trim();
  if (/^\d{10,}_/.test(base)) return "Chưa đặt tên";
  if (base === base.toUpperCase()) return base.charAt(0) + base.slice(1).toLowerCase();
  return /[^\x00-\x7F]/.test(base) ? base.charAt(0).toUpperCase() + base.slice(1) : titleCase(base);
}

/** Stable 6-character code from the Drive file id, so re-importing keeps every URL and printed QR code. */
function codeFor(driveId, taken) {
  for (let salt = 0; ; salt++) {
    const hash = createHash("sha256").update(salt ? `${driveId}:${salt}` : driveId).digest();
    const code = BigInt(`0x${hash.subarray(0, 8).toString("hex")}`).toString(36).padStart(6, "0").slice(-6);
    if (!taken.has(code)) return code;
  }
}

// ---------- Images ----------

async function writeVariants(code, source, rotate) {
  // Auto-orient from EXIF first, then apply the manual fix from sample.json (a photo taken sideways).
  let img = await sharp(source).rotate().toBuffer();
  if (rotate) img = await sharp(img).rotate(rotate).toBuffer();
  const display = await sharp(img)
    .resize({ width: DISPLAY_MAX, height: DISPLAY_MAX, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(OUT, `${code}.webp`));
  await sharp(img)
    .resize({ width: TEXTURE_MAX, height: TEXTURE_MAX, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(path.join(OUT, "tex", `${code}.webp`));
  return { imageWidth: display.width, imageHeight: display.height };
}

async function pool(items, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  });
  await Promise.all(workers);
}

// ---------- Main ----------

const catalog = JSON.parse(await readFile(CATALOG, "utf8"));
const folderId = option("--folder") ?? catalog.source?.folderId;
if (!folderId) throw new Error("Chưa có thư mục: chạy với --folder <id thư mục Drive>.");

console.log(`Đọc thư mục Drive ${folderId}…`);
const files = await crawl(folderId);
console.log(`  ${files.length} ảnh.`);

const byDriveId = new Map(catalog.artworks.filter((a) => a.drive).map((a) => [a.drive.id, a]));
const ignored = new Set((catalog.ignored ?? []).map((i) => i.id));
const taken = new Set(catalog.artworks.map((a) => a.code));
const importedAt = new Date().toISOString();
const added = [];

for (const [i, file] of files.entries()) {
  const existing = byDriveId.get(file.id);
  if (existing) {
    existing.drive.path = file.path;
    existing.drive.name = file.name;
    continue;
  }
  if (ignored.has(file.id)) continue;
  const kind = classify(file.path);
  if (!kind) {
    console.warn(`  bỏ qua (thư mục không khớp cách chia 2D/… hoặc Chân dung/…): ${file.path}/${file.name}`);
    continue;
  }
  const code = codeFor(file.id, taken);
  taken.add(code);
  const artwork = {
    code,
    title: titleFromFile(file.name),
    theme: kind.theme,
    ...(kind.medium && { medium: kind.medium }),
    ...(kind.fandom && { fandom: kind.fandom }),
    artistName: "Ẩn danh",
    imageUrl: `/artworks/${code}.webp`,
    textureUrl: `/artworks/tex/${code}.webp`,
    imageWidth: 0,
    imageHeight: 0,
    status: "approved",
    // One second apart in folder order, so "newest first" keeps the folder's order.
    createdAt: new Date(Date.parse(importedAt) - i * 1000).toISOString(),
    drive: { id: file.id, path: file.path, name: file.name, rotate: 0 },
  };
  catalog.artworks.push(artwork);
  added.push(artwork);
}

const seen = new Set(files.map((f) => f.id));
const missing = catalog.artworks.filter((a) => a.drive && !seen.has(a.drive.id));
for (const a of missing) console.warn(`  không còn trên Drive (giữ nguyên, tự quyết ẩn/xoá): ${a.code} ${a.title}`);

const toBuild = catalog.artworks.filter(
  (a) =>
    a.drive &&
    !a.drive.manual &&
    (force || !existsSync(path.join(OUT, `${a.code}.webp`)) || !existsSync(path.join(OUT, "tex", `${a.code}.webp`))),
);
// Works whose display image is managed by hand (e.g. aligned with drawing-process frames) still get a 3D texture.
const textureOnly = catalog.artworks.filter(
  (a) => a.textureUrl && (a.drive?.manual || !a.drive) && (force || !existsSync(path.join(ROOT, "public", a.textureUrl))),
);

console.log(`  mới: ${added.length}, cần tạo ảnh: ${toBuild.length}, chỉ tạo ảnh 3D: ${textureOnly.length}`);
for (const a of added) console.log(`    + ${a.code}  ${a.theme.padEnd(9)} ${a.title}  (${a.drive.path})`);
if (dryRun) process.exit(0);

await mkdir(path.join(OUT, "tex"), { recursive: true });
let failed = 0;
await pool(toBuild, async (a) => {
  try {
    Object.assign(a, await writeVariants(a.code, await download(a.drive.id), a.drive.rotate ?? 0));
    console.log(`    ✓ ${a.code} ${a.imageWidth}×${a.imageHeight}`);
  } catch (err) {
    failed++;
    console.error(`    ✗ ${a.code} ${a.title}: ${err.message}`);
  }
});
for (const a of textureOnly) {
  await sharp(path.join(ROOT, "public", a.imageUrl))
    .resize({ width: TEXTURE_MAX, height: TEXTURE_MAX, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(path.join(ROOT, "public", a.textureUrl));
  console.log(`    ✓ ${a.code} ảnh 3D`);
}

catalog.source = { folderId, importedAt };
// A work whose image failed keeps imageWidth 0, which the app's schema check rejects at build: re-run to retry.
await writeFile(CATALOG, `${JSON.stringify(catalog, null, 2)}\n`);
// Link previews are made from the display images just written (see scripts/build-images.mjs).
execFileSync(process.execPath, [path.join(ROOT, "scripts/build-images.mjs"), ...(force ? ["--force"] : [])], {
  stdio: "inherit",
});
console.log(failed ? `Xong, ${failed} ảnh lỗi: chạy lại để thử tiếp.` : "Xong.");
if (failed) process.exitCode = 1;

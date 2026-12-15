#!/usr/bin/env node
/**
 * Images made from what is already in the repo, no download needed:
 *
 *   npm run images            # make what is missing
 *   npm run images -- --force # remake everything (after changing a display image or the layout below)
 *
 *   public/artworks/share/<code>.jpg  link preview for one work (Zalo, Facebook, Messenger): 1200×630 JPG, the
 *                                     picture whole on the wall colour. Social apps do not show WebP or SVG previews.
 *   src/app/opengraph-image.jpg       link preview for every other page: the first tour stops side by side.
 *   src/app/favicon.ico, src/app/apple-icon.png  the site icon, drawn from src/app/icon.svg.
 *
 * sample.json gets `shareImageUrl` for each work that has a preview. import:drive runs this after it adds works.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG = path.join(ROOT, "src/lib/artworks/sample.json");
const PUBLIC = path.join(ROOT, "public");
const APP = path.join(ROOT, "src/app");
const SHARE_W = 1200;
const SHARE_H = 630;
const PAD = 40;
const WALL = "#f7f7f5";
const FRAME = "#2a2d36";
/**
 * The tour's opening works, in tour order, for the site-wide preview. Kept in step with the sample's tour
 * (sample.json) by hand.
 */
const SITE_PREVIEW = ["lkvejq", "swv29f", "ectjcz", "bq4wf1", "ff6bnt"];

const force = process.argv.includes("--force");

/** The picture whole and centred, with a thin frame-coloured border, on the wall colour. */
async function shareImage(source, out) {
  const inner = await sharp(source)
    .rotate()
    .resize({ width: SHARE_W - 2 * PAD, height: SHARE_H - 2 * PAD, fit: "inside" })
    .extend({ top: 6, bottom: 6, left: 6, right: 6, background: FRAME })
    .toBuffer({ resolveWithObject: true });
  await sharp({ create: { width: SHARE_W, height: SHARE_H, channels: 3, background: WALL } })
    .composite([
      {
        input: inner.data,
        left: Math.round((SHARE_W - inner.info.width) / 2),
        top: Math.round((SHARE_H - inner.info.height) / 2),
      },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(out);
}

/** Several works in a row at the same height, like a wall seen from across the room. */
async function sitePreview(sources, out) {
  const gap = 28;
  const height = SHARE_H - 2 * 70;
  const tiles = await Promise.all(
    sources.map((s) =>
      sharp(s)
        .rotate()
        .resize({ height: height - 12 })
        .extend({ top: 6, bottom: 6, left: 6, right: 6, background: FRAME })
        .toBuffer({ resolveWithObject: true }),
    ),
  );
  // Drop works from the end until the row fits, then centre it.
  while (tiles.length > 1 && tiles.reduce((w, t) => w + t.info.width, 0) + gap * (tiles.length - 1) > SHARE_W - 2 * PAD) {
    tiles.pop();
  }
  const rowWidth = tiles.reduce((w, t) => w + t.info.width, 0) + gap * (tiles.length - 1);
  let left = Math.round((SHARE_W - rowWidth) / 2);
  const composite = tiles.map((t) => {
    const item = { input: t.data, left, top: Math.round((SHARE_H - t.info.height) / 2) };
    left += t.info.width + gap;
    return item;
  });
  await sharp({ create: { width: SHARE_W, height: SHARE_H, channels: 3, background: WALL } })
    .composite(composite)
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(out);
}

/** A .ico holding one PNG, which every browser in use reads. */
function icoFromPng(png, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0);
  entry.writeUInt8(size >= 256 ? 0 : size, 1);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(header.length + entry.length, 12);
  return Buffer.concat([header, entry, png]);
}

/** Sets `key` right after `after`, so the field sits next to the other image fields in sample.json. */
function setAfter(obj, key, value, after) {
  const entries = Object.entries(obj).filter(([k]) => k !== key);
  const at = entries.findIndex(([k]) => k === after);
  entries.splice(at < 0 ? entries.length : at + 1, 0, [key, value]);
  for (const k of Object.keys(obj)) delete obj[k];
  Object.assign(obj, Object.fromEntries(entries));
}

const catalog = JSON.parse(await readFile(CATALOG, "utf8"));
const byCode = new Map(catalog.artworks.map((a) => [a.code, a]));
await mkdir(path.join(PUBLIC, "artworks/share"), { recursive: true });

let made = 0;
for (const a of catalog.artworks) {
  const url = `/artworks/share/${a.code}.jpg`;
  const out = path.join(PUBLIC, url);
  const source = path.join(PUBLIC, a.imageUrl);
  if (!existsSync(source)) continue;
  if (force || !existsSync(out)) {
    await shareImage(source, out);
    made++;
  }
  setAfter(a, "shareImageUrl", url, a.textureUrl ? "textureUrl" : "imageHeight");
}
console.log(`Ảnh xem trước của tác phẩm: tạo ${made}, có sẵn ${catalog.artworks.length - made}.`);

const siteOut = path.join(APP, "opengraph-image.jpg");
if (force || !existsSync(siteOut)) {
  const sources = SITE_PREVIEW.map((c) => byCode.get(c)).filter(Boolean).map((a) => path.join(PUBLIC, a.imageUrl));
  await sitePreview(sources, siteOut);
  console.log("Ảnh xem trước của trang web: đã tạo.");
}

const icon = await readFile(path.join(APP, "icon.svg"));
if (force || !existsSync(path.join(APP, "favicon.ico"))) {
  await writeFile(path.join(APP, "favicon.ico"), icoFromPng(await sharp(icon, { density: 300 }).resize(48, 48).png().toBuffer(), 48));
}
if (force || !existsSync(path.join(APP, "apple-icon.png"))) {
  // iOS puts the icon on its own rounded square, so this one fills the whole square.
  const glyph = await sharp(icon, { density: 600 }).resize(180, 180).png().toBuffer();
  await sharp({ create: { width: 180, height: 180, channels: 4, background: "#2747b8" } })
    .composite([{ input: glyph }])
    .png()
    .toFile(path.join(APP, "apple-icon.png"));
}

await writeFile(CATALOG, `${JSON.stringify(catalog, null, 2)}\n`);

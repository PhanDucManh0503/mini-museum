import sharp from "sharp";

/**
 * The public pictures of an approved work, made once from the student's original when an admin approves it
 * (docs/IMAGE-STORAGE.md, "Luồng: admin duyệt tranh"). Phone photos are turned the way they were taken (EXIF), and
 * nothing is enlarged: a small original stays small.
 */

/** Longest side of the picture on the work's page and in the gallery grid (through next/image). */
export const DISPLAY_SIDE = 2000;
/** Longest side of the copy hung in the 3D room, so phones do not load full-size images. */
export const TEXTURE_SIDE = 1024;
/** Link preview for social apps, as `npm run images` makes for the catalog's works (scripts/build-images.mjs). */
export const SHARE_WIDTH = 1200;
export const SHARE_HEIGHT = 630;
const SHARE_PAD = 40;
const WALL = "#f7f7f5";
const FRAME = "#2a2d36";

export type PublicImages = {
  display: Buffer;
  texture: Buffer;
  share: Buffer;
  /** Of `display`, as the page lays it out. */
  width: number;
  height: number;
};

export async function makePublicImages(original: Uint8Array): Promise<PublicImages> {
  const upright = await sharp(original).rotate().toBuffer();
  const fit = (side: number) => sharp(upright).resize({ width: side, height: side, fit: "inside", withoutEnlargement: true });

  const display = await fit(DISPLAY_SIDE).webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
  const texture = await fit(TEXTURE_SIDE).webp({ quality: 82 }).toBuffer();
  const inner = await sharp(upright)
    .resize({ width: SHARE_WIDTH - 2 * SHARE_PAD, height: SHARE_HEIGHT - 2 * SHARE_PAD, fit: "inside" })
    .extend({ top: 6, bottom: 6, left: 6, right: 6, background: FRAME })
    .toBuffer({ resolveWithObject: true });
  const share = await sharp({ create: { width: SHARE_WIDTH, height: SHARE_HEIGHT, channels: 3, background: WALL } })
    .composite([
      {
        input: inner.data,
        left: Math.round((SHARE_WIDTH - inner.info.width) / 2),
        top: Math.round((SHARE_HEIGHT - inner.info.height) / 2),
      },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  return { display: display.data, texture, share, width: display.info.width, height: display.info.height };
}

/**
 * The public copy of a drawing-process photo (QV.4), already aligned onto the finished picture by the student's
 * browser: fitted like `display`, so its steps play at the display picture's size.
 */
export async function makeProcessImage(photo: Uint8Array): Promise<Buffer> {
  return sharp(photo)
    .rotate()
    .resize({ width: DISPLAY_SIDE, height: DISPLAY_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}

/** Where version `version` of a work's pictures goes in the public bucket: a new version never overwrites an old one. */
export function publicImagePaths(code: string, version: number) {
  const dir = `${code}/v${version}`;
  return { display: `${dir}/display.webp`, texture: `${dir}/texture.webp`, share: `${dir}/share.jpg` };
}

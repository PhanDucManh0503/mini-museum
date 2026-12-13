import sharp from "sharp";

/**
 * The small picture on "Tác phẩm của tôi" (P2.5), made once when a drawing is sent. The original stays private and can
 * be several MB, too heavy for a list on a phone; works not yet approved have no public image to show instead.
 */

/** Long side, in px: about twice the size it is shown at, for sharp phone screens. */
export const THUMB_SIDE = 480;

/** Next to the original: originals/{owner_id}/{artwork_id}/thumb.webp. */
export function thumbPath(originalPath: string): string {
  return originalPath.replace(/[^/]+$/, "thumb.webp");
}

/** A WebP no larger than THUMB_SIDE, turned the way the picture is shown (EXIF rotation applied). */
export function makeThumbnail(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes)
    .autoOrient()
    .resize(THUMB_SIDE, THUMB_SIDE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
}

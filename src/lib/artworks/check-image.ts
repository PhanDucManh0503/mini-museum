import sharp, { type Metadata } from "sharp";
import { MAX_IMAGE_SIDE, MAX_UPLOAD_BYTES, MIN_IMAGE_SIDE, type ImageType } from "./submission";

/** sharp's name for each accepted type. */
const SHARP_FORMAT: Record<ImageType, string> = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" };

export type ImageCheck = { ok: true; width: number; height: number } | { ok: false; message: string };

/**
 * Opens an uploaded file and checks it is really a picture of the type it claimed, of a size we accept. The browser
 * and the storage bucket check too, but both can be fooled; this reads the bytes. Width and height are as the picture
 * is shown, so a phone photo stored sideways with an EXIF rotation counts the way it looks. `minSide` is lower for a
 * drawing-process photo (./process.ts).
 */
export async function checkImage(
  bytes: Uint8Array,
  claimedType: ImageType,
  minSide: number = MIN_IMAGE_SIDE,
): Promise<ImageCheck> {
  if (bytes.byteLength === 0) return { ok: false, message: "Ảnh tải lên bị trống, em thử lại nhé." };
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, message: `Ảnh lớn quá (tối đa ${MAX_UPLOAD_BYTES / 1024 / 1024} MB).` };
  }
  let meta: Metadata;
  try {
    meta = await sharp(bytes).metadata();
  } catch {
    return { ok: false, message: "File này không phải ảnh, hoặc ảnh bị hỏng." };
  }
  if (meta.format !== SHARP_FORMAT[claimedType]) {
    return { ok: false, message: "Chỉ nhận ảnh JPG, PNG hoặc WebP." };
  }
  if ((meta.pages ?? 1) > 1) return { ok: false, message: "Không nhận ảnh động." };
  const { width, height } = meta.autoOrient;
  if (!width || !height) return { ok: false, message: "File này không phải ảnh, hoặc ảnh bị hỏng." };
  if (Math.max(width, height) > MAX_IMAGE_SIDE) {
    return { ok: false, message: `Ảnh lớn quá (cạnh dài tối đa ${MAX_IMAGE_SIDE} px).` };
  }
  if (Math.min(width, height) < minSide) {
    return { ok: false, message: `Ảnh nhỏ quá, nhìn sẽ bị mờ (cạnh ngắn cần ít nhất ${minSide} px).` };
  }
  return { ok: true, width, height };
}

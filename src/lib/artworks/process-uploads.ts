import "server-only";
import sharp from "sharp";
import { ORIGINALS_BUCKET, failed, randomToken, type AdminClient } from "./posting";
import { MAX_UPLOAD_BYTES } from "./submission";
import { isProcessPath, processFrameSize, processPath } from "./process";

/**
 * Uploading the aligned photos of a drawing's process (QV.3, QV.4), for posting (actions.ts) and editing
 * (edit-actions.ts). Like the picture: the server hands out one signed link per frame, the browser uploads, and the
 * server opens every file before recording it. Server only.
 */

export type UploadLink = { path: string; token: string };

/** Signed links for `count` new frames of this work, in order. */
export async function processUploadLinks(
  admin: AdminClient,
  ownerId: string,
  artworkId: string,
  count: number,
): Promise<{ links: UploadLink[] } | { error: string }> {
  const links: UploadLink[] = [];
  for (let step = 1; step <= count; step++) {
    const path = processPath(ownerId, artworkId, step, randomToken());
    const { data, error } = await admin.storage.from(ORIGINALS_BUCKET).createSignedUploadUrl(path);
    if (error || !data) return failed("process: signed upload link", error);
    links.push({ path, token: data.token });
  }
  return { links };
}

/**
 * Checks the uploaded frames of a work whose picture is `picture` (its size as shown): each a path the server could
 * have made, really a JPEG, of exactly the frame size for that picture (processFrameSize, one pixel either way for
 * rounding). On any failure the uploaded frames are deleted and the student is told; nothing is recorded.
 */
export async function checkProcessUploads(
  admin: AdminClient,
  ownerId: string,
  artworkId: string,
  paths: string[],
  picture: { width: number; height: number },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (paths.length === 0) return { ok: true };
  const bad = async (error: string) => {
    await removeFiles(admin, paths, "process: remove refused");
    return { ok: false as const, error };
  };
  if (new Set(paths).size !== paths.length || !paths.every((p) => isProcessPath(p, ownerId, artworkId))) {
    failed("process: unexpected path");
    return bad("Ảnh quá trình vẽ chưa gửi được, em thử lại nhé.");
  }

  const size = processFrameSize(picture.width, picture.height);
  for (const path of paths) {
    const { data: file, error } = await admin.storage.from(ORIGINALS_BUCKET).download(path);
    if (error || !file) {
      failed("process: download", error);
      return bad("Ảnh quá trình vẽ chưa tải lên xong, em thử gửi lại nhé.");
    }
    if (file.size > MAX_UPLOAD_BYTES) return bad("Ảnh quá trình vẽ lớn quá, em thử lại nhé.");
    let meta;
    try {
      meta = await sharp(new Uint8Array(await file.arrayBuffer())).metadata();
    } catch {
      return bad("Có ảnh quá trình vẽ bị hỏng, em thử lại nhé.");
    }
    const fits =
      meta.format === "jpeg" &&
      Math.abs((meta.width ?? 0) - size.width) <= 1 &&
      Math.abs((meta.height ?? 0) - size.height) <= 1;
    if (!fits) {
      failed("process: wrong format or size");
      return bad("Ảnh quá trình vẽ không khớp với tranh, em căn lại rồi gửi nhé.");
    }
  }
  return { ok: true };
}

/** Deletes files no longer used. Not worth failing over: a leftover only takes space. */
export async function removeFiles(admin: AdminClient, paths: string[], step: string): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await admin.storage.from(ORIGINALS_BUCKET).remove(paths);
  if (error) failed(step, error);
}

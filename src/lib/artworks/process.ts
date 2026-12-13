import { z } from "zod";

/**
 * Photos of a drawing taken while it was being drawn (QV.3, QV.4), shared by the form in the browser and the Server
 * Actions. The browser aligns each photo onto the finished picture (src/lib/process) and uploads the aligned frame,
 * never the photo itself: only the paper is kept, so a hand, a face or a room at the photo's edge is cut away, and
 * redrawing it on a canvas drops the camera's EXIF data (place, time, phone).
 *
 * The frames are stored in order in artworks.process_paths; the finished picture is the last step and is not stored
 * again. Approving a work makes a public copy of each next to its other pictures (src/lib/admin/pictures/publish.ts).
 */

/** Photos taken while drawing, besides the finished picture: 2 to 6 steps in all. */
export const MAX_PROCESS_PHOTOS = 5;

/** Longest side of an aligned frame. Must match DISPLAY_SIDE in src/lib/admin/pictures/images.ts (test checks). */
export const PROCESS_SIDE = 2000;

/** Aligned frames are JPEG, as the canvas encodes them. */
export const PROCESS_TYPE = "image/jpeg";

/**
 * The size of every aligned frame for a picture of `width`×`height`: the same shape, its longest side at most
 * PROCESS_SIDE, never enlarged. The browser makes frames this size and the server accepts only this size.
 */
export function processFrameSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, PROCESS_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Where an aligned frame goes in the originals bucket, next to the work's picture. A new random `token` (made by the
 * server) every upload, so a frame is never written over one still in use.
 */
export function processPath(ownerId: string, artworkId: string, step: number, token: string): string {
  return `${ownerId}/${artworkId}/process-${step}-${token}.jpg`;
}

/** Whether `path` is a frame path the server could have made for this work. */
export function isProcessPath(path: string, ownerId: string, artworkId: string): boolean {
  const folder = `${ownerId}/${artworkId}/`;
  return path.startsWith(folder) && /^process-[1-9]-[a-z0-9]{12}\.jpg$/.test(path.slice(folder.length));
}

/**
 * Step `step` (from 1) of a work's public process photos, next to its `display.webp` in the same version's folder of
 * the public bucket: hiding, removing or deleting the work deletes them with the rest.
 */
export function publicProcessPath(displayPath: string, step: number): string {
  return `${displayPath.slice(0, displayPath.lastIndexOf("/"))}/process-${step}.webp`;
}

/** How many frames the browser is about to upload. */
export const processCountSchema = z.coerce
  .number()
  .int()
  .min(0)
  .max(MAX_PROCESS_PHOTOS, `Tối đa ${MAX_PROCESS_PHOTOS} ảnh quá trình vẽ.`);

/**
 * What an edit does to the frames (P2.6): keep them, remove them, or replace them all with new ones. A new picture
 * drops the old frames whatever the form says: they were aligned to the old picture.
 */
export const PROCESS_MODES = ["keep", "clear", "replace"] as const;
export type ProcessMode = (typeof PROCESS_MODES)[number];
export const processModeSchema = z.enum(PROCESS_MODES).default("keep");

import { z } from "zod";
import { MAX_IMAGE_SIDE, MIN_IMAGE_SIDE } from "./submission";

/**
 * Drawing-process photos posted with a work (docs/PLAN.md, QV.3, QV.4): photos taken while drawing, aligned by the
 * student's browser onto the finished picture's frame, and uploaded as JPEG copies of the same shape. Where they are
 * kept is decided here, for the posting Server Actions, the admin's publishing and the public pages alike.
 */

/** Photos before the finished picture, so a work plays at most six steps. Matches artworks.process_steps. */
export const MAX_PROCESS_STEPS = 5;
/** Longest side of an aligned photo: the size of the work's display picture, which plays as the last step. */
export const PROCESS_FRAME_SIDE = 2000;
export const PROCESS_TYPE = "image/jpeg";
/**
 * Shortest side of an aligned photo. It has the picture's shape at a smaller size, so the longest and narrowest picture
 * accepted gives a copy thinner than MIN_IMAGE_SIDE, which must not be refused.
 */
export const MIN_PROCESS_SIDE = Math.floor((MIN_IMAGE_SIDE * PROCESS_FRAME_SIDE) / MAX_IMAGE_SIDE);

export const processStepsSchema = z.coerce.number().int().min(0).max(MAX_PROCESS_STEPS);

/** Step `step` (1 = the first photo) in the originals bucket, next to the work's own picture. */
export function processPath(ownerId: string, artworkId: string, step: number): string {
  return `${ownerId}/${artworkId}/process-${step}.jpg`;
}

/**
 * A work's `steps` process photos in the originals bucket, in order: in the folder of its picture (`original_path`), so
 * works imported from the catalog (catalog/{code}/, no account) find theirs too.
 */
export function processPaths(originalPath: string, steps: number): string[] {
  const dir = originalPath.slice(0, originalPath.lastIndexOf("/"));
  return Array.from({ length: steps }, (_, i) => `${dir}/process-${i + 1}.jpg`);
}

/** Every path a work's process photos could have, to clear what an earlier attempt left. */
export function allProcessPaths(ownerId: string, artworkId: string): string[] {
  return Array.from({ length: MAX_PROCESS_STEPS }, (_, i) => processPath(ownerId, artworkId, i + 1));
}

/** Step `step` in the public bucket, in the same version folder as the display picture: {code}/v{n}/process-{i}.webp. */
export function publicProcessPath(code: string, version: number, step: number): string {
  return `${code}/v${version}/process-${step}.webp`;
}

/** The public paths of a shown work's `steps` process photos, found from its display picture's path. */
export function publicProcessPaths(displayPath: string, steps: number): string[] {
  const dir = displayPath.slice(0, displayPath.lastIndexOf("/"));
  return Array.from({ length: steps }, (_, i) => `${dir}/process-${i + 1}.webp`);
}

/** Why a work's process photos were not taken: one did not arrive (send again), or one cannot be used (change it). */
export const PROCESS_PROBLEM = {
  missing: "Ảnh quá trình vẽ chưa tải lên được, em gửi lại nhé.",
  refused:
    "Có ảnh quá trình vẽ không dùng được (file hỏng, hoặc khác khung với bức tranh). Em bỏ ảnh đó hoặc thêm lại rồi gửi nhé.",
} as const;
export type ProcessProblem = keyof typeof PROCESS_PROBLEM;

/** An aligned photo must have the finished picture's shape (within 2%), or its steps would not line up. */
export function sameShape(a: { width: number; height: number }, b: { width: number; height: number }): boolean {
  const ratio = b.width / b.height;
  return Math.abs(a.width / a.height - ratio) <= 0.02 * ratio;
}

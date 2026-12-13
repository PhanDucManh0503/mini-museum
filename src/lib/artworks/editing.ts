import { IMAGE_TYPES, type ImageType } from "./submission";
import type { ArtworkRowStatus } from "./owner-status";

/**
 * Which of a student's works they may change themselves, and what changing them does (P2.6).
 *
 * - pending: still waiting for review; edits keep its place in the queue.
 * - changes_requested: a teacher asked for changes; sending the edit puts it back in the queue (pending) as a new
 *   submission, so submitted_at moves to now and it counts toward the daily limit.
 * - approved: not yet. Its public version must stay on show (and its printed QR code working) while an edit waits,
 *   which needs a place for the waiting edit and changes to the review queue: a later task. Until then a teacher
 *   corrects it from /admin/artworks.
 * - rejected, hidden, removed: final; the student posts a new drawing instead.
 */
export const EDITABLE_STATUSES = ["pending", "changes_requested"] as const satisfies readonly ArtworkRowStatus[];
export type EditableStatus = (typeof EDITABLE_STATUSES)[number];

export function canEdit(status: ArtworkRowStatus): status is EditableStatus {
  return (EDITABLE_STATUSES as readonly string[]).includes(status);
}

/** Whether saving an edit sends the work back to review as a new submission. */
export function resubmits(status: EditableStatus): boolean {
  return status === "changes_requested";
}

/**
 * Where a replacement picture goes: a new name every time, never over the current original. The AI's look at a work
 * (P4.3) and admins' preview links are tied to the original's path, so a new path means "a new picture"; and if the
 * new one fails its check, the current one is still there. `token` is random, made by the server.
 */
export function replacementPath(ownerId: string, artworkId: string, type: ImageType, token: string): string {
  return `${ownerId}/${artworkId}/original-${token}.${IMAGE_TYPES[type]}`;
}

/** Whether `path` is a replacement path the server could have made for this work and type. */
export function isReplacementPath(path: string, ownerId: string, artworkId: string, type: ImageType): boolean {
  const name = path.slice(`${ownerId}/${artworkId}/`.length);
  return (
    path.startsWith(`${ownerId}/${artworkId}/`) && new RegExp(`^original-[a-z0-9]{12}\\.${IMAGE_TYPES[type]}$`).test(name)
  );
}

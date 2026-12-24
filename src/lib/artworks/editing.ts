import { IMAGE_TYPES, type ImageType } from "./submission";
import type { ArtworkRowStatus } from "./owner-status";
import { processStepsSchema } from "./process";
import { VOICE_TYPES, voiceTypeSchema, type VoiceType } from "./voice";

/**
 * Which of a student's works they may change themselves, and what changing them does (P2.6, P2.11).
 *
 * - pending: still waiting for review; edits keep its place in the queue.
 * - changes_requested: a teacher asked for changes; sending the edit puts it back in the queue (pending) as a new
 *   submission, so submitted_at moves to now and it counts toward the daily limit.
 * - approved (P2.11): the edit waits for an admin in artwork_edits (supabase/schema.sql), and the version on show,
 *   with its printed QR code, stays as it is until an admin accepts it. A new edit replaces the one waiting. Not a new
 *   submission: it does not count toward the daily limit.
 * - rejected, hidden, removed: final; the student posts a new drawing instead.
 */
export const EDITABLE_STATUSES = [
  "pending",
  "changes_requested",
  "approved",
] as const satisfies readonly ArtworkRowStatus[];
export type EditableStatus = (typeof EDITABLE_STATUSES)[number];

export function canEdit(status: ArtworkRowStatus): status is EditableStatus {
  return (EDITABLE_STATUSES as readonly string[]).includes(status);
}

/** Whether saving an edit sends the work back to review as a new submission. */
export function resubmits(status: EditableStatus): boolean {
  return status === "changes_requested";
}

/** Whether an edit waits for an admin, the work staying on show as it was meanwhile (P2.11). */
export function waitsForReview(status: EditableStatus): boolean {
  return status === "approved";
}

/**
 * Where a replacement picture goes: a new name every time, never over the current original. The AI's look at a work
 * (P4.3) and admins' preview links are tied to the original's path, so a new path means "a new picture"; and if the
 * new one fails its check, the current one is still there. `token` is random, made by the server.
 */
export function replacementPath(ownerId: string, artworkId: string, type: ImageType, token: string): string {
  return `${ownerId}/${artworkId}/original-${token}.${IMAGE_TYPES[type]}`;
}

/** The random part the server puts in the names of one edit's uploads (replacementPath and the staged paths below). */
export const UPLOAD_TOKEN = /^[a-z0-9]{12}$/;

/**
 * What an edit of a work not on show yet does to its drawing-process photos (QV.3) and its recording (3D.7): a field
 * left out keeps them. processSteps: the work's photos become these many new ones (0 removes them). voice: "remove",
 * or the type of a new recording. A work on show cannot change them yet (its edit waits for an admin, P2.11, and the
 * admin's side shows only details and picture). Null if a field is not one of these.
 */
export type ExtrasChange = { processSteps?: number; voice?: "remove" | VoiceType };

export function parseExtras(fields: Record<string, string | undefined>): ExtrasChange | null {
  const change: ExtrasChange = {};
  if (fields.processSteps !== undefined) {
    const steps = processStepsSchema.safeParse(fields.processSteps);
    if (!steps.success || fields.processSteps === "") return null;
    change.processSteps = steps.data;
  }
  if (fields.voice !== undefined) {
    if (fields.voice === "remove") change.voice = "remove";
    else {
      const type = voiceTypeSchema.safeParse(fields.voice);
      if (!type.success) return null;
      change.voice = type.data;
    }
  }
  return change;
}

/** Whether an edit changes the process photos or the recording at all. */
export function changesExtras(change: ExtrasChange): boolean {
  return change.processSteps !== undefined || change.voice !== undefined;
}

/**
 * Where an edit's new process photo and recording wait until the edit is saved: next to the files in use, under
 * names nothing reads, so a failed upload or check leaves the work as it was. Saving moves them to the names
 * processPath and voicePath give. A work's files are all cleared together (src/lib/supabase/storage.ts), leftovers too.
 */
export function stagedProcessPath(ownerId: string, artworkId: string, token: string, step: number): string {
  return `${ownerId}/${artworkId}/process-${step}-${token}.jpg`;
}

/** Whether a file next to a work's picture has a name only an edit's upload gets (`token`, startEdit). */
export function isEditUpload(name: string): boolean {
  const token = /^(?:original|process-\d+|voice)-([^.]+)\.\w+$/.exec(name)?.[1];
  return token !== undefined && UPLOAD_TOKEN.test(token);
}

export function stagedVoicePath(ownerId: string, artworkId: string, token: string, type: VoiceType): string {
  return `${ownerId}/${artworkId}/voice-${token}.${VOICE_TYPES[type]}`;
}

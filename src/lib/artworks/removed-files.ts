import type { SupabaseClient } from "@supabase/supabase-js";
import { listFiles } from "@/lib/supabase/storage";
import { NARRATION_BUCKET } from "./buckets";
import { forgetResizedPictures } from "./image-cache";

/**
 * Deleting every file of a removed work: the original, the small picture, the drawing-process photos and the student's
 * recording (private bucket), what is left of its public pictures, and the commentary's audio. Needs the secret key.
 *
 * Done at once when an admin removes the work or the student deletes it, and once more by the daily cron
 * (/api/clean-drafts): `artworks.files_due_at`, set with the removal, marks the works still owed that second pass. It
 * catches files the first pass failed on, and an upload that arrived after it (an upload link works for 2 hours).
 * Works removed before this existed have no mark, so nothing deletes their files.
 */
export const SECOND_PASS_AFTER_MS = 3 * 60 * 60 * 1000;
/** Per run; anything left goes the next day. */
const BATCH = 100;

type Secret = Pick<SupabaseClient, "from" | "storage">;
export type RemovedWork = { id: string; code: string; owner_id: string | null; original_path: string | null };
type SweptWork = RemovedWork & { approved_at: string | null };

/** The work's own folders. Never a whole account's or a bucket's: exactly `<owner or "catalog">/<work>`. */
export function removedFolders(work: RemovedWork): { bucket: string; folder: string }[] {
  const originals = new Set<string>();
  if (work.owner_id) originals.add(`${work.owner_id}/${work.id}`);
  const folder = /^([^/]+\/[^/]+)\/[^/]+$/.exec(work.original_path ?? "")?.[1];
  if (folder) originals.add(folder);
  return [
    ...[...originals].map((f) => ({ bucket: "originals", folder: f })),
    { bucket: "artworks", folder: work.code },
    { bucket: NARRATION_BUCKET, folder: work.code },
  ];
}

/** Tries every folder even when one fails; the first problem, or null when all files are gone. */
export async function deleteRemovedFiles(secret: Pick<Secret, "storage">, work: RemovedWork): Promise<string | null> {
  let problem: string | null = null;
  for (const { bucket, folder } of removedFolders(work)) {
    const listed = await listFiles(secret, bucket, folder);
    if ("error" in listed) {
      problem ??= `list ${bucket}: ${listed.error.message}`;
      continue;
    }
    if (listed.files.length === 0) continue;
    const { error } = await secret.storage.from(bucket).remove(listed.files);
    if (error) problem ??= `remove ${bucket}: ${error.message}`;
    else if (bucket === "artworks") await forgetResizedPictures(listed.files);
  }
  return problem;
}

/** The daily second pass. A work never shown has no link or QR code to answer for, so its row goes too. */
export async function sweepRemovedWorks(secret: Secret, now: Date): Promise<{ swept: number } | { error: string }> {
  const { data, error } = await secret
    .from("artworks")
    .select("id, code, owner_id, original_path, approved_at")
    .eq("status", "removed")
    .lt("files_due_at", new Date(now.getTime() - SECOND_PASS_AFTER_MS).toISOString())
    .order("files_due_at")
    .limit(BATCH)
    .overrideTypes<SweptWork[], { merge: false }>();
  if (error) return { error: `find removed works: ${error.message}` };
  let swept = 0;
  let problem: string | null = null;
  for (const work of data ?? []) {
    const left = await deleteRemovedFiles(secret, work);
    if (left) {
      problem ??= left;
      continue;
    }
    const table = secret.from("artworks");
    const { error: doneError } = await (work.approved_at === null && work.owner_id !== null
      ? table.delete().eq("id", work.id).eq("status", "removed")
      : table.update({ files_due_at: null }).eq("id", work.id));
    if (doneError) problem ??= `mark done: ${doneError.message}`;
    else swept += 1;
  }
  return problem ? { error: problem } : { swept };
}

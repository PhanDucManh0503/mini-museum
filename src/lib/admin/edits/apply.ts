import type { SupabaseClient } from "@supabase/supabase-js";
import { publishPictures, type Pictures } from "@/lib/admin/pictures/publish";
import { dropUnrecorded, withholdIfLocked } from "@/lib/admin/pictures/remove";
import { forgetResizedPictures } from "@/lib/artworks/image-cache";
import { processPaths, publicProcessPaths } from "@/lib/artworks/process";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import { publicVoicePath } from "@/lib/artworks/voice";
import type { EditReview } from "./form";

/**
 * Carries out an admin's decision on an edit of a work on show (P2.11), with a Supabase client acting as that admin,
 * as approving a new work does (src/lib/admin/review/apply.ts): the database checks again that they are one.
 *
 * Accepting an edit with a new picture makes the public pictures from it first (the next version), then records the
 * decision; if making them fails, nothing changes and the admin can press again. Once recorded, the old version's
 * public pictures are deleted here. The originals bucket is not the admin's to change: what to delete or remake there
 * (the replaced original, a refused picture, the small picture) is returned for ./originals.ts.
 */
export type EditDecisionResult =
  | { ok: true; code: string; originals: OriginalsChange }
  | { ok: false; reason: "not_waiting" }
  | { ok: false; reason: "not_admin" }
  | { ok: false; reason: "failed"; step: string; error?: string };

/** What changes in the private originals bucket after the decision. */
export type OriginalsChange =
  | { kind: "none" }
  /**
   * An accepted new picture: it is the work's original now, the old one goes, the small picture follows the new. The
   * drawing-process photos, aligned onto the old picture, go too (QV.4).
   */
  | { kind: "replaced"; newPath: string; oldPath: string; oldProcess: string[] }
  /** A refused new picture: nothing uses it. */
  | { kind: "dropped"; path: string };

type Admin = Pick<SupabaseClient, "from" | "storage" | "rpc">;

type EditRow = { status: string; submitted_at: string; original_path: string | null };
type WorkRow = {
  code: string;
  status: string;
  original_path: string | null;
  image_version: number;
  display_path: string | null;
  texture_path: string | null;
  share_path: string | null;
  process_steps: number;
  audio_path: string | null;
};

export async function decideEdit(
  supabase: Admin,
  { artworkId, submittedAt, decision, note }: Omit<EditReview, "note"> & { note?: string },
): Promise<EditDecisionResult> {
  const [{ data: edit, error: editError }, { data: work, error: workError }] = await Promise.all([
    supabase
      .from("artwork_edits")
      .select("status, submitted_at, original_path")
      .eq("artwork_id", artworkId)
      .maybeSingle<EditRow>(),
    supabase
      .from("artworks")
      .select("code, status, original_path, image_version, display_path, texture_path, share_path, process_steps, audio_path")
      .eq("id", artworkId)
      .maybeSingle<WorkRow>(),
  ]);
  if (editError) return failed("find edit", editError);
  if (workError) return failed("find work", workError);
  // Same edit: its time to the millisecond here; the database compares it exactly.
  const sameEdit = edit && new Date(edit.submitted_at).getTime() === new Date(submittedAt).getTime();
  if (!edit || !sameEdit || edit.status !== "pending" || !work || work.status !== "approved" || !work.original_path) {
    return { ok: false, reason: "not_waiting" };
  }
  const accept = decision === "accept";
  const newPicture = edit.original_path;

  let pictures: Pictures | null = null;
  if (accept && newPicture) {
    // The student's recording is about the work, not the picture: it moves to the new version with it.
    const published = await publishPictures(supabase, { ...work, original_path: newPicture, voice: work.audio_path });
    if (!published.ok) {
      await dropUnrecorded(supabase, work.code, work.image_version + 1);
      return failed(published.step, published.error);
    }
    pictures = published.pictures;
  }

  const { data: code, error } = await supabase.rpc("review_artwork_edit", {
    artwork_id: artworkId,
    submitted_at: submittedAt,
    accept,
    note: note ?? null,
    ...pictures,
  });
  if (pictures && (error || typeof code !== "string")) await dropUnrecorded(supabase, work.code, pictures.version);
  if (error?.code === "P0002") return { ok: false, reason: "not_waiting" };
  if (error?.code === "42501") return { ok: false, reason: "not_admin" };
  if (error || typeof code !== "string") return failed("record decision", error);

  if (!newPicture) return { ok: true, code, originals: { kind: "none" } };
  if (!accept) {
    // Sent while an admin was accepting the edit before it, this one can carry the picture that is now the work's own.
    const inUse = newPicture === work.original_path;
    return { ok: true, code, originals: inUse ? { kind: "none" } : { kind: "dropped", path: newPicture } };
  }
  // The version on show before: nothing links to it any more. A file that fails to go is only logged.
  const old = [work.display_path, work.texture_path, work.share_path].filter((p): p is string => !!p);
  if (work.display_path) old.push(...publicProcessPaths(work.display_path, work.process_steps));
  if (work.audio_path) old.push(publicVoicePath(work.code, work.image_version, work.audio_path));
  if (old.length > 0) {
    const { error: removeError } = await supabase.storage.from(PUBLIC_BUCKET).remove(old);
    if (removeError) console.error("[edits] old public pictures left behind", removeError.message);
    else await forgetResizedPictures(old);
  }
  await withholdIfLocked(supabase, code);
  const oldProcess = work.original_path ? processPaths(work.original_path, work.process_steps) : [];
  return { ok: true, code, originals: { kind: "replaced", newPath: newPicture, oldPath: work.original_path, oldProcess } };
}

function failed(step: string, error?: { message: string; code?: string } | null): EditDecisionResult {
  const detail = error ? `${error.code ?? ""} ${error.message}`.trim() : undefined;
  return { ok: false, reason: "failed", step, error: detail };
}

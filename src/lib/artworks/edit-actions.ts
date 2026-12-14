"use server";

import { randomInt } from "node:crypto";
import { checkSubmissionLimit } from "@/lib/limits";
import { adminSupabase } from "@/lib/supabase/admin";
import { checkImage } from "./check-image";
import { canEdit, isReplacementPath, replacementPath, resubmits, waitsForReview, type EditableStatus } from "./editing";
import { isArtworkRowStatus } from "./owner-status";
import { allProcessPaths } from "./process";
import { ORIGINALS_BUCKET, failed, poster, storeThumbnail, type AdminClient } from "./posting";
import { artworkDetailsSchema, imageFileSchema, type ArtworkDetails, type ImageType } from "./submission";
import { ArtworkCodeSchema } from "./schema";

/**
 * A student edits a work of theirs that is waiting for review or that a teacher asked them to change (P2.6), or one on
 * show (P2.11), whose edit waits in artwork_edits for an admin while the work stays as it is (which statuses and why:
 * editing.ts). The code, and so the link and QR code, never changes.
 *
 * Without a new picture it is one step, saveEdit. With one, like posting: startEdit returns a signed link for a new
 * path, the browser uploads, and finishEdit checks the picture and saves everything together, so a failed upload
 * changes nothing. Writes go through the secret key (students cannot write to `artworks`), each only if the work's
 * status is still the one the student saw: a teacher deciding at the same moment wins, and the student is told.
 */

/** saved: changed at once; resubmitted: back in the review queue; proposed: waiting for an admin, the work on show. */
export type EditOutcome = "saved" | "resubmitted" | "proposed";
export type EditResult = { error: string } | { code: string; outcome: EditOutcome };
export type StartEditResult = { error: string } | { path: string; token: string };

const CHANGED_MEANWHILE = "Giáo viên vừa xem bức tranh này. Em tải lại trang để xem tình trạng mới nhé.";
const NOT_EDITABLE = "Bức tranh này không sửa được nữa.";

type Work = { id: string; code: string; status: EditableStatus; original_path: string; owner_id: string };

/** The student's own work by its code, if they may edit it now. */
async function editableWork(
  admin: AdminClient,
  ownerId: string,
  code: string,
): Promise<{ work: Work } | { error: string }> {
  if (!ArtworkCodeSchema.safeParse(code).success) return { error: NOT_EDITABLE };
  const { data, error } = await admin
    .from("artworks")
    .select("id, code, status, original_path, owner_id")
    .eq("code", code)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) return failed("edit: find work", error);
  if (!data || !data.original_path || !isArtworkRowStatus(data.status) || !canEdit(data.status)) {
    return { error: NOT_EDITABLE };
  }
  return { work: data as Work };
}

function parseDetails(fields: Record<string, string>): { details: ArtworkDetails } | { error: string } {
  const parsed = artworkDetailsSchema.safeParse(fields);
  return parsed.success ? { details: parsed.data } : { error: parsed.error.issues[0].message };
}

/** Sending a work back to review is a new submission: it counts toward the daily limit (editing.ts). */
async function limitFor(work: Work, ownerId: string): Promise<{ error: string } | null> {
  if (!resubmits(work.status)) return null;
  const limit = await checkSubmissionLimit(ownerId);
  return limit.ok ? null : { error: limit.message };
}

/**
 * Writes the edit if the work still has the status the student saw. A resubmission becomes pending and moves to the
 * back of the queue (submitted_at), keeping the teacher's note for the record until the next decision replaces it.
 */
async function save(
  admin: AdminClient,
  work: Work,
  details: ArtworkDetails,
  picture?: { path: string; width: number; height: number },
): Promise<EditResult> {
  if (waitsForReview(work.status)) return propose(admin, work, details, picture);
  const again = resubmits(work.status);
  const { data, error } = await admin
    .from("artworks")
    .update({
      title: details.title,
      theme: details.theme,
      medium: details.medium ?? null,
      fandom: details.fandom ?? null,
      description: details.description ?? null,
      // The process photos were aligned onto the old picture: a new one drops them (the student can post again).
      ...(picture && {
        original_path: picture.path,
        image_width: picture.width,
        image_height: picture.height,
        process_steps: 0,
      }),
      ...(again && { status: "pending", submitted_at: new Date().toISOString() }),
    })
    .eq("id", work.id)
    .eq("status", work.status)
    .eq("original_path", work.original_path)
    .select("id");
  if (error) return failed("edit: save", error);
  if (data.length === 0) return { error: CHANGED_MEANWHILE };
  return { code: work.code, outcome: again ? "resubmitted" : "saved" };
}

type Picture = { path: string; width: number; height: number };

/**
 * An edit of a work on show (P2.11): written to artwork_edits, replacing the one waiting, and back to "waiting" if an
 * admin had refused the last one. Without a new picture, a picture still waiting from the last edit is kept (the form
 * shows the last edit's details, and choosing no picture means "keep what I sent"). A waiting picture this edit
 * replaces is deleted, unless an admin accepted it meanwhile and it is now the work's own.
 */
type WaitingRow = { status: string; original_path: string | null; image_width: number | null; image_height: number | null };

async function propose(
  admin: AdminClient,
  work: Work,
  details: ArtworkDetails,
  picture?: Picture,
): Promise<EditResult> {
  const { data: last, error: readError } = await admin
    .from("artwork_edits")
    .select("status, original_path, image_width, image_height")
    .eq("artwork_id", work.id)
    .maybeSingle<WaitingRow>();
  if (readError) return failed("edit: read waiting edit", readError);
  const waiting: Picture | null =
    last?.status === "pending" && last.original_path && last.image_width && last.image_height
      ? { path: last.original_path, width: last.image_width, height: last.image_height }
      : null;
  const sent = picture ?? waiting;

  const { error } = await admin.from("artwork_edits").upsert(
    {
      artwork_id: work.id,
      title: details.title,
      theme: details.theme,
      medium: details.medium ?? null,
      fandom: details.fandom ?? null,
      description: details.description ?? null,
      original_path: sent?.path ?? null,
      image_width: sent?.width ?? null,
      image_height: sent?.height ?? null,
      status: "pending",
      review_note: null,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: "artwork_id" },
  );
  if (error) return failed("edit: save waiting edit", error);

  if (picture && waiting && waiting.path !== picture.path) {
    const { data: now } = await admin.from("artworks").select("original_path").eq("id", work.id).maybeSingle();
    if (now && now.original_path !== waiting.path) {
      const { error: removeError } = await admin.storage.from(ORIGINALS_BUCKET).remove([waiting.path]);
      if (removeError) failed("edit: remove replaced waiting picture", removeError);
    }
  }
  return { code: work.code, outcome: "proposed" };
}

/** An edit that keeps the picture. */
export async function saveEdit(code: string, fields: Record<string, string>): Promise<EditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code);
  if ("error" in found) return found;
  const limited = await limitFor(found.work, who.profile.id);
  if (limited) return limited;
  return save(admin, found.work, parsed.details);
}

const TOKEN_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** An edit with a new picture, step 1: a link to upload it to a new path. Nothing is saved yet. */
export async function startEdit(code: string, fields: Record<string, string>): Promise<StartEditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  const image = imageFileSchema.safeParse(fields);
  if (!image.success) return { error: image.error.issues[0].message };
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code);
  if ("error" in found) return found;
  const limited = await limitFor(found.work, who.profile.id);
  if (limited) return limited;

  let token = "";
  for (let i = 0; i < 12; i++) token += TOKEN_ALPHABET[randomInt(TOKEN_ALPHABET.length)];
  const path = replacementPath(who.profile.id, found.work.id, image.data.imageType, token);
  const { data, error } = await admin.storage.from(ORIGINALS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return failed("edit: signed upload link", error);
  return { path, token: data.token };
}

/** Step 2: checks the uploaded picture, then saves it with the details. The old original is deleted after. */
export async function finishEdit(
  code: string,
  fields: Record<string, string>,
  upload: { path: string; imageType: string },
): Promise<EditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  const image = imageFileSchema.shape.imageType.safeParse(upload.imageType);
  if (!image.success) return failed("edit: bad imageType");
  const imageType: ImageType = image.data;
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code);
  if ("error" in found) return found;
  const { work } = found;
  // Only a path startEdit could have made for this work: never another student's file, nor the current original.
  if (!isReplacementPath(upload.path, who.profile.id, work.id, imageType)) return failed("edit: unexpected path");
  const limited = await limitFor(work, who.profile.id);
  if (limited) return limited;

  const { data: file, error: downloadError } = await admin.storage.from(ORIGINALS_BUCKET).download(upload.path);
  if (downloadError || !file) {
    failed("edit: download", downloadError);
    return { error: "Ảnh chưa tải lên xong, em thử gửi lại nhé." };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = await checkImage(bytes, imageType);
  if (!check.ok) {
    await admin.storage.from(ORIGINALS_BUCKET).remove([upload.path]);
    return { error: check.message };
  }

  const result = await save(admin, work, parsed.details, { path: upload.path, width: check.width, height: check.height });
  if ("error" in result) {
    await admin.storage.from(ORIGINALS_BUCKET).remove([upload.path]);
    return result;
  }
  // A work on show keeps its original and small picture until an admin accepts the edit (src/lib/admin/edits/).
  if (result.outcome === "proposed") return result;
  // Saved: the old original and the process photos aligned onto it are no longer used by anything. The small picture
  // follows the new one.
  await storeThumbnail(admin, upload.path, bytes);
  const { error: removeError } = await admin.storage
    .from(ORIGINALS_BUCKET)
    .remove([work.original_path, ...allProcessPaths(work.owner_id, work.id)]);
  if (removeError) failed("edit: remove old original", removeError);
  return result;
}

"use server";

import { randomInt } from "node:crypto";
import { checkSubmissionLimit } from "@/lib/limits";
import { adminSupabase } from "@/lib/supabase/admin";
import { checkImage } from "./check-image";
import { canEdit, isReplacementPath, replacementPath, resubmits, type EditableStatus } from "./editing";
import { isArtworkRowStatus } from "./owner-status";
import { ORIGINALS_BUCKET, failed, poster, storeThumbnail, type AdminClient } from "./posting";
import { artworkDetailsSchema, imageFileSchema, type ArtworkDetails, type ImageType } from "./submission";
import { ArtworkCodeSchema } from "./schema";

/**
 * A student edits a work of theirs that is waiting for review or that a teacher asked them to change (P2.6; which
 * statuses and why: editing.ts). The code, and so the link and QR code, never changes.
 *
 * Without a new picture it is one step, saveEdit. With one, like posting: startEdit returns a signed link for a new
 * path, the browser uploads, and finishEdit checks the picture and saves everything together, so a failed upload
 * changes nothing. Writes go through the secret key (students cannot write to `artworks`), each only if the work's
 * status is still the one the student saw: a teacher deciding at the same moment wins, and the student is told.
 */

export type EditResult = { error: string } | { code: string; resubmitted: boolean };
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
  const again = resubmits(work.status);
  const { data, error } = await admin
    .from("artworks")
    .update({
      title: details.title,
      theme: details.theme,
      medium: details.medium ?? null,
      fandom: details.fandom ?? null,
      description: details.description ?? null,
      ...(picture && { original_path: picture.path, image_width: picture.width, image_height: picture.height }),
      ...(again && { status: "pending", submitted_at: new Date().toISOString() }),
    })
    .eq("id", work.id)
    .eq("status", work.status)
    .eq("original_path", work.original_path)
    .select("id");
  if (error) return failed("edit: save", error);
  if (data.length === 0) return { error: CHANGED_MEANWHILE };
  return { code: work.code, resubmitted: again };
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
  // Saved: the old original is no longer used by anything. The small picture follows the new one.
  await storeThumbnail(admin, upload.path, bytes);
  const { error: removeError } = await admin.storage.from(ORIGINALS_BUCKET).remove([work.original_path]);
  if (removeError) failed("edit: remove old original", removeError);
  return result;
}

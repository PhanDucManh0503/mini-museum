"use server";

import { z } from "zod";
import { checkSubmissionLimit } from "@/lib/limits";
import { adminSupabase } from "@/lib/supabase/admin";
import { checkImage } from "./check-image";
import { canEdit, isReplacementPath, replacementPath, resubmits, type EditableStatus } from "./editing";
import { isArtworkRowStatus } from "./owner-status";
import { ORIGINALS_BUCKET, failed, poster, randomToken, storeThumbnail, type AdminClient } from "./posting";
import { MAX_PROCESS_PHOTOS, processCountSchema, processModeSchema, type ProcessMode } from "./process";
import { checkProcessUploads, processUploadLinks, removeFiles, type UploadLink } from "./process-uploads";
import { artworkDetailsSchema, imageFileSchema, type ArtworkDetails, type ImageType } from "./submission";
import { ArtworkCodeSchema } from "./schema";

/**
 * A student edits a work of theirs that is waiting for review or that a teacher asked them to change (P2.6; which
 * statuses and why: editing.ts). The code, and so the link and QR code, never changes.
 *
 * Without new files it is one step, saveEdit. With a new picture or new process photos (QV.3), like posting:
 * startEdit returns signed links for new paths, the browser uploads, and finishEdit checks the files and saves
 * everything together, so a failed upload changes nothing. Writes go through the secret key (students cannot write
 * to `artworks`), each only if the work's status and picture are still the ones the student saw: a teacher deciding
 * at the same moment wins, and the student is told. Files no longer used are deleted after the save.
 */

export type EditResult = { error: string } | { code: string; resubmitted: boolean };
export type StartEditResult = { error: string } | { picture: UploadLink | null; process: UploadLink[] };

const CHANGED_MEANWHILE = "Giáo viên vừa xem bức tranh này. Em tải lại trang để xem tình trạng mới nhé.";
const NOT_EDITABLE = "Bức tranh này không sửa được nữa.";

type Work = {
  id: string;
  code: string;
  status: EditableStatus;
  original_path: string;
  owner_id: string;
  image_width: number | null;
  image_height: number | null;
  process_paths: string[] | null;
};

/** The student's own work by its code, if they may edit it now. */
async function editableWork(
  admin: AdminClient,
  ownerId: string,
  code: string,
): Promise<{ work: Work } | { error: string }> {
  if (!ArtworkCodeSchema.safeParse(code).success) return { error: NOT_EDITABLE };
  const { data, error } = await admin
    .from("artworks")
    .select("id, code, status, original_path, owner_id, image_width, image_height, process_paths")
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

/** What the form asks for the process photos: keep, clear, or replace with `count` new ones. */
function parseProcess(fields: Record<string, string>): { mode: ProcessMode; count: number } | { error: string } {
  const mode = processModeSchema.safeParse(fields.processMode || undefined);
  const count = processCountSchema.safeParse(fields.processCount || "0");
  if (!mode.success || !count.success) return { error: "Ảnh quá trình vẽ chưa đúng, em thử lại nhé." };
  if ((mode.data === "replace") !== count.data > 0) return failed("edit: process mode and count disagree");
  return { mode: mode.data, count: count.data };
}

/** Sending a work back to review is a new submission: it counts toward the daily limit (editing.ts). */
async function limitFor(work: Work, ownerId: string): Promise<{ error: string } | null> {
  if (!resubmits(work.status)) return null;
  const limit = await checkSubmissionLimit(ownerId);
  return limit.ok ? null : { error: limit.message };
}

/**
 * Writes the edit if the work still has the status and picture the student saw. A resubmission becomes pending and
 * moves to the back of the queue (submitted_at), keeping the teacher's note for the record until the next decision
 * replaces it. `processPaths`: the new frames, null for none, undefined to leave them as they are.
 */
async function save(
  admin: AdminClient,
  work: Work,
  details: ArtworkDetails,
  picture?: { path: string; width: number; height: number },
  processPaths?: string[] | null,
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
      ...(processPaths !== undefined && { process_paths: processPaths?.length ? processPaths : null }),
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

/** After a save: the frames the work had that it no longer uses. */
function framesLeftBehind(work: Work, processPaths: string[] | null | undefined): string[] {
  if (processPaths === undefined) return [];
  return (work.process_paths ?? []).filter((p) => !(processPaths ?? []).includes(p));
}

/** An edit without new files: the details, and maybe removing the process photos. */
export async function saveEdit(code: string, fields: Record<string, string>): Promise<EditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  const process = parseProcess(fields);
  if ("error" in process) return process;
  if (process.mode === "replace") return failed("edit: new process photos need startEdit");
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code);
  if ("error" in found) return found;
  const limited = await limitFor(found.work, who.profile.id);
  if (limited) return limited;
  const processPaths = process.mode === "clear" ? null : undefined;
  const result = await save(admin, found.work, parsed.details, undefined, processPaths);
  if (!("error" in result)) await removeFiles(admin, framesLeftBehind(found.work, processPaths), "edit: remove frames");
  return result;
}

/** An edit with a new picture or new process photos, step 1: links to upload them to new paths. Nothing is saved. */
export async function startEdit(code: string, fields: Record<string, string>): Promise<StartEditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  const process = parseProcess(fields);
  if ("error" in process) return process;
  const newPicture = Boolean(fields.imageType);
  const image = imageFileSchema.safeParse(fields);
  if (newPicture && !image.success) return { error: image.error.issues[0].message };
  if (!newPicture && process.count === 0) return failed("edit: startEdit with nothing to upload");
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code);
  if ("error" in found) return found;
  const limited = await limitFor(found.work, who.profile.id);
  if (limited) return limited;

  let picture: UploadLink | null = null;
  if (newPicture && image.success) {
    const path = replacementPath(who.profile.id, found.work.id, image.data.imageType, randomToken());
    const { data, error } = await admin.storage.from(ORIGINALS_BUCKET).createSignedUploadUrl(path);
    if (error || !data) return failed("edit: signed upload link", error);
    picture = { path, token: data.token };
  }
  const frames = await processUploadLinks(admin, who.profile.id, found.work.id, process.count);
  if ("error" in frames) return frames;
  return { picture, process: frames.links };
}

const uploadSchema = z.object({
  picturePath: z.string().optional(),
  imageType: z.string().optional(),
  processPaths: z.array(z.string()).max(MAX_PROCESS_PHOTOS).default([]),
});

/**
 * Step 2: checks the uploaded files, then saves them with the details. Files the work no longer uses (the old
 * original, old process photos) are deleted after. A new picture without new process photos drops the old ones: they
 * were aligned to the old picture.
 */
export async function finishEdit(
  code: string,
  fields: Record<string, string>,
  upload: { picturePath?: string; imageType?: string; processPaths?: string[] },
): Promise<EditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  const process = parseProcess(fields);
  if ("error" in process) return process;
  const files = uploadSchema.safeParse(upload);
  if (!files.success) return failed("edit: bad upload");
  const { picturePath, processPaths } = files.data;
  if (process.mode === "replace" ? processPaths.length !== process.count : processPaths.length > 0) {
    return failed("edit: process photos do not match the form");
  }
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code);
  if ("error" in found) return found;
  const { work } = found;
  const limited = await limitFor(work, who.profile.id);
  if (limited) return limited;
  // Whatever goes wrong from here, the new files are not used: delete them.
  const discard = () => removeFiles(admin, [...(picturePath ? [picturePath] : []), ...processPaths], "edit: discard");

  let picture: { path: string; width: number; height: number; bytes: Uint8Array } | undefined;
  if (picturePath) {
    const image = imageFileSchema.shape.imageType.safeParse(files.data.imageType);
    if (!image.success) return failed("edit: bad imageType");
    const imageType: ImageType = image.data;
    // Only a path startEdit could have made for this work: never another student's file, nor the current original.
    if (!isReplacementPath(picturePath, who.profile.id, work.id, imageType)) return failed("edit: unexpected path");
    const { data: file, error: downloadError } = await admin.storage.from(ORIGINALS_BUCKET).download(picturePath);
    if (downloadError || !file) {
      failed("edit: download", downloadError);
      await discard();
      return { error: "Ảnh chưa tải lên xong, em thử gửi lại nhé." };
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = await checkImage(bytes, imageType);
    if (!check.ok) {
      await discard();
      return { error: check.message };
    }
    picture = { path: picturePath, width: check.width, height: check.height, bytes };
  }

  // New frames are checked against the picture the work will have: the new one, or the one it keeps.
  const kept = work.image_width && work.image_height ? { width: work.image_width, height: work.image_height } : null;
  const size = picture ?? kept;
  if (processPaths.length > 0) {
    if (!size) {
      await discard();
      return failed("edit: work has no picture size");
    }
    const frames = await checkProcessUploads(admin, who.profile.id, work.id, processPaths, size);
    if (!frames.ok) {
      await discard();
      return { error: frames.error };
    }
  }

  const newFrames =
    process.mode === "replace" ? processPaths : process.mode === "clear" || picture ? null : undefined;
  const result = await save(admin, work, parsed.details, picture, newFrames);
  if ("error" in result) {
    await discard();
    return result;
  }
  if (picture) {
    // The small picture follows the new one; the old original is no longer used by anything.
    await storeThumbnail(admin, picture.path, picture.bytes);
    await removeFiles(admin, [work.original_path], "edit: remove old original");
  }
  await removeFiles(admin, framesLeftBehind(work, newFrames), "edit: remove frames");
  return result;
}

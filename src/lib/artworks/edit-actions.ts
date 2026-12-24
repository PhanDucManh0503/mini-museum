"use server";

import { randomInt } from "node:crypto";
import { checkSubmissionLimit } from "@/lib/limits";
import { adminSupabase } from "@/lib/supabase/admin";
import { checkImage } from "./check-image";
import {
  UPLOAD_TOKEN,
  canEdit,
  changesExtras,
  parseExtras,
  replacementPath,
  resubmits,
  stagedProcessPath,
  stagedVoicePath,
  waitsForReview,
  type EditableStatus,
  type ExtrasChange,
} from "./editing";
import { isArtworkRowStatus } from "./owner-status";
import {
  MIN_PROCESS_SIDE,
  PROCESS_PROBLEM,
  PROCESS_TYPE,
  allProcessPaths,
  processPath,
  sameShape,
  type ProcessProblem,
} from "./process";
import {
  ORIGINALS_BUCKET,
  postingRefusal,
  failed,
  mediumRefusal,
  poster,
  sectionRefusal,
  storeThumbnail,
  type AdminClient,
} from "./posting";
import { artworkDetailsSchema, imageFileSchema, type ArtworkDetails, type ImageType } from "./submission";
import { ArtworkCodeSchema } from "./schema";
import { allVoicePaths, checkVoice, voicePath } from "./voice";

/**
 * A student edits a work of theirs that is waiting for review or that a teacher asked them to change (P2.6), or one on
 * show (P2.11), whose edit waits in artwork_edits for an admin while the work stays as it is (which statuses and why:
 * editing.ts). The code, and so the link and QR code, never changes.
 *
 * A work not on show yet can also get new drawing-process photos (QV.3) and a new recording (3D.7), or lose them
 * (editing.ts, ExtrasChange); one on show cannot yet.
 *
 * Without a new file it is one step, saveEdit. With one, like posting: startEdit returns signed links for new paths,
 * the browser uploads, and finishEdit checks the files and saves everything together, so a failed upload changes
 * nothing: new files wait under names nothing reads until the edit is saved (editing.ts, staged paths). Writes go
 * through the secret key (students cannot write to `artworks`), each only if the work is still as this request read it:
 * a teacher deciding at the same moment wins, and the student is told. A file the work uses is never deleted, even when
 * the same request arrives twice.
 */

type Picture = { path: string; width: number; height: number };

/** saved: changed at once; resubmitted: back in the review queue; proposed: waiting for an admin, the work on show. */
export type EditOutcome = "saved" | "resubmitted" | "proposed";
export type EditResult = { error: string } | { code: string; outcome: EditOutcome };
type Upload = { path: string; token: string };
/** `token` names this edit's uploads; finishEdit gets it back and finds them from it. */
export type StartEditResult =
  | { error: string }
  | { token: string; picture: Upload | null; process: Upload[]; voice: Upload | null };
export type CancelEditResult = { error: string } | { ok: true };

const CHANGED_MEANWHILE =
  "Bức tranh này vừa có thay đổi: giáo viên vừa xem, hoặc em vừa sửa ở chỗ khác. Em tải lại trang rồi thử lại nhé.";
const NOT_EDITABLE = "Bức tranh này không sửa được nữa.";
const ON_SHOW_EXTRAS = "Tranh đang trưng bày: ảnh quá trình vẽ và bản thu âm chưa đổi được.";

type Work = {
  id: string;
  code: string;
  theme: string;
  medium: string | null;
  status: EditableStatus;
  original_path: string;
  owner_id: string;
  image_width: number;
  image_height: number;
  edited_at: string;
};

/**
 * The student's own work by its code, if they may edit it now, and (`details`) put it in that section, drawn with that
 * medium.
 */
async function editableWork(
  admin: AdminClient,
  ownerId: string,
  code: string,
  details?: Pick<ArtworkDetails, "theme" | "medium">,
): Promise<{ work: Work } | { error: string }> {
  if (!ArtworkCodeSchema.safeParse(code).success) return { error: NOT_EDITABLE };
  const { data, error } = await admin
    .from("artworks")
    .select("id, code, theme, medium, status, original_path, owner_id, image_width, image_height, edited_at")
    .eq("code", code)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) return failed("edit: find work", error);
  if (
    !data ||
    !data.original_path ||
    !data.image_width ||
    !data.image_height ||
    !isArtworkRowStatus(data.status) ||
    !canEdit(data.status)
  ) {
    return { error: NOT_EDITABLE };
  }
  const closed = details
    ? ((await sectionRefusal(details.theme, data.theme)) ??
      (await mediumRefusal(details.medium, data.medium ?? undefined)))
    : null;
  if (closed) return closed;
  return { work: data as Work };
}

function parseDetails(fields: Record<string, string>): { details: ArtworkDetails } | { error: string } {
  const parsed = artworkDetailsSchema.safeParse(fields);
  return parsed.success ? { details: parsed.data } : { error: parsed.error.issues[0].message };
}

/** The process and recording part of an edit, refused for a work on show. */
function extrasFor(work: Work, fields: Record<string, string>): { extras: ExtrasChange } | { error: string } {
  const extras = parseExtras(fields);
  if (!extras) return failed("edit: bad processSteps or voice");
  if (waitsForReview(work.status) && changesExtras(extras)) return { error: ON_SHOW_EXTRAS };
  return { extras };
}

/** What a saved edit leaves for its process photos: new ones, none, or (undefined) the ones it had. */
function processAfter(extras: ExtrasChange, newPicture: boolean): number | undefined {
  // The process photos were aligned onto the old picture: a new one without new photos drops them.
  return extras.processSteps ?? (newPicture ? 0 : undefined);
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
  extras: ExtrasChange,
  picture?: Picture,
): Promise<EditResult> {
  if (waitsForReview(work.status)) return propose(admin, work, details, picture);
  const again = resubmits(work.status);
  const steps = processAfter(extras, Boolean(picture));
  const { voice } = extras;
  const { data, error } = await admin
    .from("artworks")
    .update({
      title: details.title,
      theme: details.theme,
      medium: details.medium ?? null,
      fandom: details.fandom ?? null,
      description: details.description ?? null,
      ...(picture && { original_path: picture.path, image_width: picture.width, image_height: picture.height }),
      ...(steps !== undefined && { process_steps: steps }),
      ...(voice && { audio_path: voice === "remove" ? null : voicePath(work.owner_id, work.id, voice) }),
      ...(again && { status: "pending", submitted_at: new Date().toISOString() }),
      // A teacher who opened the work before this save decides nothing on it (review_artwork()'s seen_edited_at).
      edited_at: new Date().toISOString(),
    })
    .eq("id", work.id)
    .eq("status", work.status)
    .eq("original_path", work.original_path)
    .eq("edited_at", work.edited_at)
    .select("id");
  if (error) return failed("edit: save", error);
  if (data.length === 0) return { error: CHANGED_MEANWHILE };
  return { code: work.code, outcome: again ? "resubmitted" : "saved" };
}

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

/**
 * After a saved edit (not a proposed one): the files it replaced are deleted, and its new process photos and recording
 * take the names the work's row now points to. Not worth failing the edit over, which is saved: a file that could not
 * be moved is logged, and the admin's review then shows the work without it.
 */
async function placeFiles(
  admin: AdminClient,
  work: Work,
  extras: ExtrasChange,
  token: string | null,
  picture: boolean,
): Promise<void> {
  const bucket = admin.storage.from(ORIGINALS_BUCKET);
  const steps = processAfter(extras, picture);
  const old = [
    ...(picture ? [work.original_path] : []),
    ...(steps !== undefined ? allProcessPaths(work.owner_id, work.id) : []),
    ...(extras.voice ? allVoicePaths(work.owner_id, work.id) : []),
  ];
  if (old.length > 0) {
    const { error } = await bucket.remove(old);
    if (error) failed("edit: remove replaced files", error);
  }
  if (!token) return;
  for (let step = 1; step <= (steps ?? 0); step++) {
    const from = stagedProcessPath(work.owner_id, work.id, token, step);
    const { error } = await bucket.move(from, processPath(work.owner_id, work.id, step));
    if (error) failed("edit: place a process photo", error);
  }
  if (extras.voice && extras.voice !== "remove") {
    const from = stagedVoicePath(work.owner_id, work.id, token, extras.voice);
    const { error } = await bucket.move(from, voicePath(work.owner_id, work.id, extras.voice));
    if (error) failed("edit: place the recording", error);
  }
}

/** An edit with no new file: details, and maybe removing the process photos or the recording. */
export async function saveEdit(code: string, fields: Record<string, string>): Promise<EditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const off = await postingRefusal(who.profile);
  if (off) return off;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code, parsed.details);
  if ("error" in found) return found;
  const { work } = found;
  const asked = extrasFor(work, fields);
  if ("error" in asked) return asked;
  const { extras } = asked;
  const newFiles = extras.processSteps || (extras.voice && extras.voice !== "remove");
  if (newFiles) return failed("edit: new files need startEdit");
  const limited = await limitFor(work, who.profile.id);
  if (limited) return limited;
  const result = await save(admin, work, parsed.details, extras);
  if (!("error" in result) && result.outcome !== "proposed") await placeFiles(admin, work, extras, null, false);
  return result;
}

const TOKEN_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/**
 * An edit with new files, step 1: a link to upload each to a new path (a new picture if fields has imageType, the
 * process photos and recording ExtrasChange asks for). Nothing is saved yet.
 */
export async function startEdit(code: string, fields: Record<string, string>): Promise<StartEditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const off = await postingRefusal(who.profile);
  if (off) return off;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  const image = fields.imageType ? imageFileSchema.safeParse(fields) : null;
  if (image && !image.success) return { error: image.error.issues[0].message };
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code, parsed.details);
  if ("error" in found) return found;
  const { work } = found;
  const asked = extrasFor(work, fields);
  if ("error" in asked) return asked;
  const { extras } = asked;
  const newVoice = extras.voice && extras.voice !== "remove" ? extras.voice : null;
  if (!image && !extras.processSteps && !newVoice) return failed("edit: nothing to upload");
  const limited = await limitFor(work, who.profile.id);
  if (limited) return limited;

  let token = "";
  for (let i = 0; i < 12; i++) token += TOKEN_ALPHABET[randomInt(TOKEN_ALPHABET.length)];
  const bucket = admin.storage.from(ORIGINALS_BUCKET);
  async function link(path: string): Promise<Upload | null> {
    const { data, error } = await bucket.createSignedUploadUrl(path);
    if (error || !data) return null;
    return { path, token: data.token };
  }
  const paths = {
    picture: image?.data ? replacementPath(work.owner_id, work.id, image.data.imageType, token) : null,
    process: Array.from({ length: extras.processSteps ?? 0 }, (_, i) =>
      stagedProcessPath(work.owner_id, work.id, token, i + 1),
    ),
    voice: newVoice ? stagedVoicePath(work.owner_id, work.id, token, newVoice) : null,
  };
  const picture = paths.picture ? await link(paths.picture) : null;
  const process = await Promise.all(paths.process.map(link));
  const voice = paths.voice ? await link(paths.voice) : null;
  if ((paths.picture && !picture) || process.some((p) => !p) || (paths.voice && !voice)) {
    return failed("edit: signed upload link");
  }
  return { token, picture, process: process as Upload[], voice };
}

/** The same for each new process photo of an edit: arrived, and of the finished picture's shape. Null when all are. */
async function checkStagedProcess(
  admin: AdminClient,
  work: Work,
  token: string,
  steps: number,
  picture: { width: number; height: number },
): Promise<ProcessProblem | null> {
  for (let step = 1; step <= steps; step++) {
    const path = stagedProcessPath(work.owner_id, work.id, token, step);
    const { data: file, error } = await admin.storage.from(ORIGINALS_BUCKET).download(path);
    if (error || !file) {
      failed("edit: download a process photo", error);
      return "missing";
    }
    const check = await checkImage(new Uint8Array(await file.arrayBuffer()), PROCESS_TYPE, MIN_PROCESS_SIDE);
    if (!check.ok || !sameShape(check, picture)) return "refused";
  }
  return null;
}

/**
 * Which of a refused edit's uploads may be deleted: none if the work was saved meanwhile (maybe by this same edit sent
 * twice, whose files are now being placed) or cannot be read, and never a picture the work or its waiting edit uses.
 * What stays is private and goes with the work.
 */
async function unusedOf(admin: AdminClient, work: Work, staged: string[]): Promise<string[]> {
  const [now, edit] = await Promise.all([
    admin.from("artworks").select("original_path, edited_at").eq("id", work.id).maybeSingle(),
    admin.from("artwork_edits").select("original_path").eq("artwork_id", work.id).maybeSingle(),
  ]);
  if (now.error || edit.error || !now.data || now.data.edited_at !== work.edited_at) return [];
  const used = [now.data.original_path, edit.data?.original_path];
  return staged.filter((path) => !used.includes(path));
}

/**
 * Step 2: checks what was uploaded, then saves it with the details. The files it replaces are deleted after. `token`
 * is startEdit's, and every path is made from it and the work (never one the browser sends): never another student's
 * file, nor one in use. `imageType` is null when the edit keeps the picture.
 */
export async function finishEdit(
  code: string,
  fields: Record<string, string>,
  upload: { token: string; imageType: string | null },
): Promise<EditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const parsed = parseDetails(fields);
  if ("error" in parsed) return parsed;
  if (!UPLOAD_TOKEN.test(upload.token)) return failed("edit: bad token");
  const { token } = upload;
  let imageType: ImageType | null = null;
  if (upload.imageType !== null) {
    const image = imageFileSchema.shape.imageType.safeParse(upload.imageType);
    if (!image.success) return failed("edit: bad imageType");
    imageType = image.data;
  }
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");

  const found = await editableWork(admin, who.profile.id, code, parsed.details);
  if ("error" in found) return found;
  const { work } = found;
  const asked = extrasFor(work, fields);
  if ("error" in asked) return asked;
  const { extras } = asked;
  const path = imageType ? replacementPath(work.owner_id, work.id, imageType, token) : null;
  // Sent twice (a retry after a lost answer): this edit is already in, and its picture is the one in use.
  if (path && path === work.original_path) return { code: work.code, outcome: "saved" };
  const limited = await limitFor(work, who.profile.id);
  if (limited) return limited;

  const bucket = admin.storage.from(ORIGINALS_BUCKET);
  const newVoice = extras.voice && extras.voice !== "remove" ? extras.voice : null;
  const staged = [
    ...(path ? [path] : []),
    ...Array.from({ length: extras.processSteps ?? 0 }, (_, i) =>
      stagedProcessPath(work.owner_id, work.id, token, i + 1),
    ),
    ...(newVoice ? [stagedVoicePath(work.owner_id, work.id, token, newVoice)] : []),
  ];
  // With nothing uploaded it is saveEdit's, which checks the rules and whether the site takes edits. An upload has
  // passed them in startEdit, and one under way when an admin turns edits off is let through, as in posting.
  if (staged.length === 0) return failed("edit: finish without uploads");
  async function refuse(error: string): Promise<EditResult> {
    const unused = await unusedOf(admin!, work, staged);
    if (unused.length > 0) await bucket.remove(unused);
    return { error };
  }

  let picture: (Picture & { bytes: Uint8Array }) | undefined;
  if (path && imageType) {
    const { data: file, error: downloadError } = await bucket.download(path);
    if (downloadError || !file) {
      failed("edit: download", downloadError);
      return refuse("Ảnh chưa tải lên xong, em thử gửi lại nhé.");
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = await checkImage(bytes, imageType);
    if (!check.ok) return refuse(check.message);
    picture = { path, width: check.width, height: check.height, bytes };
  }
  const shape = picture ?? { width: work.image_width, height: work.image_height };
  const steps = extras.processSteps ? await checkStagedProcess(admin, work, token, extras.processSteps, shape) : null;
  if (steps) return refuse(PROCESS_PROBLEM[steps]);
  if (newVoice) {
    const { data: file, error } = await bucket.download(stagedVoicePath(work.owner_id, work.id, token, newVoice));
    if (error || !file) {
      failed("edit: download the recording", error);
      return refuse("Bản ghi âm chưa tải lên được, em gửi lại nhé.");
    }
    const check = checkVoice(new Uint8Array(await file.arrayBuffer()), newVoice);
    if (!check.ok) return refuse(check.message);
  }

  const result = await save(admin, work, parsed.details, extras, picture);
  if ("error" in result) return refuse(result.error);
  // A work on show keeps its original and small picture until an admin accepts the edit (src/lib/admin/edits/).
  if (result.outcome === "proposed") return result;
  // Saved: the small picture follows the new one, and the files it replaced are no longer used by anything.
  if (picture) await storeThumbnail(admin, picture.path, picture.bytes);
  await placeFiles(admin, work, extras, token, Boolean(picture));
  return result;
}

/**
 * P2.11: the student takes back the edit of a work on show that is still waiting. The work stays as it is; a new
 * picture the edit sent is deleted, unless an admin accepted it meanwhile and it is the work's own.
 */
export async function cancelEdit(code: string): Promise<CancelEditResult> {
  const who = await poster();
  if ("error" in who) return who;
  const admin = adminSupabase();
  if (!admin) return failed("edit: SUPABASE_SECRET_KEY is not set");
  const found = await editableWork(admin, who.profile.id, code);
  if ("error" in found) return found;
  const { work } = found;
  const gone = "Không còn bản sửa nào đang chờ: có thể giáo viên vừa xem xong. Em tải lại trang nhé.";
  if (!waitsForReview(work.status)) return { error: gone };

  const { data: waiting, error: readError } = await admin
    .from("artwork_edits")
    .select("original_path, submitted_at")
    .eq("artwork_id", work.id)
    .eq("status", "pending")
    .maybeSingle();
  if (readError) return failed("edit: read waiting edit", readError);
  if (!waiting) return { error: gone };
  // Only the edit the student saw: one an admin decided, or one sent again from another tab, stays.
  const { data: deleted, error } = await admin
    .from("artwork_edits")
    .delete()
    .eq("artwork_id", work.id)
    .eq("status", "pending")
    .eq("submitted_at", waiting.submitted_at)
    .select("artwork_id");
  if (error) return failed("edit: cancel waiting edit", error);
  if (deleted.length === 0) return { error: gone };

  if (waiting.original_path && waiting.original_path !== work.original_path) {
    const { error: removeError } = await admin.storage.from(ORIGINALS_BUCKET).remove([waiting.original_path]);
    if (removeError) failed("edit: remove cancelled picture", removeError);
  }
  return { ok: true };
}

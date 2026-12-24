"use server";

import { z } from "zod";
import { checkSubmissionLimit } from "@/lib/limits";
import { adminSupabase } from "@/lib/supabase/admin";
import { checkImage } from "./check-image";
import { newArtworkCode } from "./codes";
import {
  ORIGINALS_BUCKET as BUCKET,
  TRY_LATER,
  failed,
  poster,
  postingRefusal,
  mediumRefusal,
  sectionRefusal,
  storeThumbnail,
  type AdminClient,
} from "./posting";
import {
  MIN_PROCESS_SIDE,
  PROCESS_PROBLEM,
  PROCESS_TYPE,
  allProcessPaths,
  processPath,
  processStepsSchema,
  sameShape,
  type ProcessProblem,
} from "./process";
import { thumbPath } from "./thumbnail";
import { IMAGE_TYPES, originalPath, submissionSchema, type ImageType } from "./submission";
import { allVoicePaths, checkVoice, voicePath, voiceTypeSchema, type VoiceType } from "./voice";

/**
 * Posting a drawing (P2.4), in two steps so the picture goes straight from the browser to storage, not through
 * Vercel (which caps a request at about 4.5 MB). See docs/IMAGE-STORAGE.md, "Luồng: học sinh đăng tranh".
 *
 * 1. startSubmission: checks the account, the form and the daily limit, writes a pending row and returns a signed
 *    link that can upload one file, to one path the server chose; and one more for each drawing-process photo the
 *    student aligned (QV.3, QV.4; ./process.ts), and one for their own recording about it if they made one (3D.7;
 *    ./voice.ts).
 * 2. The browser uploads the picture, and those files, with those links.
 * 3. finishSubmission: opens the files, checks them, and records them. Only then does the work count as sent.
 *
 * Both write with the secret key (students cannot write to `artworks`), so every check happens here first.
 * The AI suggestions in the form (P4.2, P4.5) come before this, from ./ai-actions.ts: posting never calls the AI.
 */

type Upload = { path: string; token: string };
export type StartResult = { error: string } | ({ artworkId: string; process: Upload[]; voice: Upload | null } & Upload);
export type FinishResult = { error: string } | { code: string };

/**
 * How long a started work is left alone: another tab may still be uploading to it, since its links work for 2 hours.
 * Past that nothing can arrive any more, and the next attempt takes it over.
 */
const DRAFT_IN_USE_MS = 3 * 60 * 60 * 1000;
/** With this many unfinished works, the oldest is taken over anyway, so repeated attempts never pile up rows. */
const MAX_DRAFTS = 10;

/**
 * `previous` is the work the same form started before and could not finish (lost signal), so a retry goes on with it
 * instead of starting another. Two tabs never share one: each posts its own drawing.
 */
export async function startSubmission(
  fields: Record<string, string>,
  previous: string | null = null,
): Promise<StartResult> {
  const who = await poster();
  if ("error" in who) return who;
  const { profile } = who;
  const off = await postingRefusal(profile);
  if (off) return off;

  const parsed = submissionSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { title, theme, medium, fandom, description, imageType } = parsed.data;
  const closed = (await sectionRefusal(theme)) ?? (await mediumRefusal(medium));
  if (closed) return closed;
  const steps = processStepsSchema.safeParse(fields.processSteps ?? "0");
  if (!steps.success) return failed("start: bad processSteps");
  const voiceType = fields.voiceType ? voiceTypeSchema.safeParse(fields.voiceType) : null;
  if (voiceType && !voiceType.success) return failed("start: bad voiceType");

  const admin = adminSupabase();
  if (!admin) return failed("start: SUPABASE_SECRET_KEY is not set");
  const limit = await checkSubmissionLimit(profile.id);
  if (!limit.ok) return { error: limit.message };

  const details = { title, theme, medium: medium ?? null, fandom: fandom ?? null, description: description ?? null };

  const draft = await takeDraft(admin, profile.id, details, previous);
  if ("error" in draft) return draft;

  let artworkId: string;
  if (draft.id) {
    artworkId = draft.id;
    // A file that arrived but was never checked may sit there, maybe of another type: start clean.
    const originals = (Object.keys(IMAGE_TYPES) as ImageType[]).map((t) => originalPath(profile.id, artworkId, t));
    const leftovers = [
      ...originals,
      thumbPath(originals[0]),
      ...allProcessPaths(profile.id, artworkId),
      ...allVoicePaths(profile.id, artworkId),
    ];
    // They must go: the links below cannot write over a file that is there.
    const { error: clearError } = await admin.storage.from(BUCKET).remove(leftovers);
    if (clearError) return failed("start: clear the draft's files", clearError);
  } else {
    const created = await insertWithNewCode(admin, { ...details, owner_id: profile.id });
    if ("error" in created) return created;
    artworkId = created.id;
  }

  // Each link writes its file once and never over it (no upsert), though Supabase keeps a link valid for 2 hours:
  // once finishSubmission has checked the files, the student cannot put others in their place before or after a
  // teacher looks at them. A retry starts again here, which clears the files and makes new links.
  const path = originalPath(profile.id, artworkId, imageType);
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return failed("start: signed upload link", error);
  const process: Upload[] = [];
  for (let step = 1; step <= steps.data; step++) {
    const stepPath = processPath(profile.id, artworkId, step);
    const link = await admin.storage.from(BUCKET).createSignedUploadUrl(stepPath);
    if (link.error || !link.data) return failed("start: signed upload link for a process photo", link.error);
    process.push({ path: stepPath, token: link.data.token });
  }
  let voice: Upload | null = null;
  if (voiceType) {
    const recording = voicePath(profile.id, artworkId, voiceType.data);
    const link = await admin.storage.from(BUCKET).createSignedUploadUrl(recording);
    if (link.error || !link.data) return failed("start: signed upload link for the recording", link.error);
    voice = { path: recording, token: link.data.token };
  }
  return { artworkId, path, token: data.token, process, voice };
}

/**
 * An earlier attempt that never finished uploading (closed tab, lost signal), now holding `details`: reused rather
 * than piling up rows. The id is null when there is none to take. Taking one moves its created_at to now, which is
 * how other tabs, and a finishSubmission still running for the old attempt, see that it is no longer theirs.
 */
async function takeDraft(
  admin: AdminClient,
  ownerId: string,
  details: Record<string, string | null>,
  previous: string | null,
): Promise<{ id: string | null } | { error: string }> {
  const { data: drafts, error } = await admin
    .from("artworks")
    .select("id, created_at")
    .eq("owner_id", ownerId)
    .is("original_path", null)
    .order("created_at", { ascending: true })
    .limit(MAX_DRAFTS);
  if (error) return failed("start: find drafts", error);

  if (previous && z.uuid().safeParse(previous).success) {
    const { data: earlier, error: earlierError } = await admin
      .from("artworks")
      .select("code, original_path")
      .eq("id", previous)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (earlierError) return failed("start: find the previous attempt", earlierError);
    // It arrived after all, and only the answer was lost: sending again would make a second copy.
    if (earlier?.original_path) {
      return { error: `Lần gửi trước đã tới nơi rồi (mã tranh ${earlier.code}). Muốn đổi gì, em sửa ở "Tranh của em" nhé.` };
    }
  }

  const oldest = drafts[0];
  const free =
    oldest &&
    (drafts.length >= MAX_DRAFTS || Date.now() - new Date(oldest.created_at).getTime() > DRAFT_IN_USE_MS);
  const draft = drafts.find((d) => d.id === previous) ?? (free ? oldest : null);
  if (!draft) return { id: null };

  const { data: taken, error: takeError } = await admin
    .from("artworks")
    .update({ ...details, created_at: new Date().toISOString() })
    .eq("id", draft.id)
    .eq("created_at", draft.created_at)
    .is("original_path", null)
    .select("id");
  if (takeError) return failed("start: take the draft", takeError);
  // Taken or finished by another tab a moment ago: start a new one.
  return { id: taken.length > 0 ? draft.id : null };
}

/** Inserts a pending work with a fresh code, trying again if the code is taken. */
async function insertWithNewCode(
  admin: AdminClient,
  row: Record<string, string | null>,
): Promise<{ id: string } | { error: string }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await admin
      .from("artworks")
      .insert({ ...row, code: newArtworkCode() })
      .select("id")
      .single();
    if (!error) return { id: data.id };
    // 23505: unique violation, here the code (1 in a few hundred thousand while the table is small). Anything
    // else will not get better by retrying.
    if (error.code !== "23505") return failed("start: insert", error);
  }
  return failed("start: insert, no free code after 5 tries");
}

const finishSchema = z.object({
  artworkId: z.uuid(),
  imageType: z.enum(Object.keys(IMAGE_TYPES) as [ImageType, ...ImageType[]]),
  processSteps: processStepsSchema,
  voiceType: voiceTypeSchema.nullable(),
});

export async function finishSubmission(
  artworkId: string,
  imageType: string,
  processSteps = 0,
  voiceType: string | null = null,
): Promise<FinishResult> {
  const who = await poster();
  if ("error" in who) return who;
  const { profile } = who;

  const parsed = finishSchema.safeParse({ artworkId, imageType, processSteps, voiceType });
  if (!parsed.success) return failed("finish: bad artworkId or imageType");
  const admin = adminSupabase();
  if (!admin) return failed("finish: SUPABASE_SECRET_KEY is not set");

  // Only the student's own work, found by id and owner together.
  const { data: work, error } = await admin
    .from("artworks")
    .select("id, code, original_path, created_at")
    .eq("id", parsed.data.artworkId)
    .eq("owner_id", profile.id)
    .maybeSingle();
  if (error) return failed("finish: find work", error);
  if (!work) return { error: "Không tìm thấy bức tranh này, em gửi lại từ đầu nhé." };
  // Sent twice (a double tap, a retry after a lost answer): it is already in.
  if (work.original_path) return { code: work.code };

  // Checked again here: several tabs could all have started before the limit was reached.
  const limit = await checkSubmissionLimit(profile.id);
  if (!limit.ok) return { error: limit.message };

  // Deletes files that failed a check, unless the row moved on meanwhile (the same request sent twice, or the draft
  // taken over): they may be the ones in use now. What stays goes with the draft (DB.9).
  const drop = async (paths: string[]) => {
    const { data: now } = await admin
      .from("artworks")
      .select("id")
      .eq("id", work.id)
      .eq("created_at", work.created_at)
      .is("original_path", null)
      .maybeSingle();
    if (now) await admin.storage.from(BUCKET).remove(paths);
  };

  const path = originalPath(profile.id, work.id, parsed.data.imageType);
  const { data: file, error: downloadError } = await admin.storage.from(BUCKET).download(path);
  if (downloadError || !file) {
    failed("finish: download", downloadError);
    return { error: "Ảnh chưa tải lên xong, em thử gửi lại nhé." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = await checkImage(bytes, parsed.data.imageType);
  if (!check.ok) {
    await drop([path]);
    return { error: check.message };
  }

  const steps = await checkProcessPhotos(admin, profile.id, work.id, parsed.data.processSteps, check);
  if (steps) {
    await drop(allProcessPaths(profile.id, work.id));
    return { error: PROCESS_PROBLEM[steps] };
  }

  const voice = parsed.data.voiceType ? await checkRecording(admin, profile.id, work.id, parsed.data.voiceType) : null;
  if (voice && !voice.ok) {
    await drop(allVoicePaths(profile.id, work.id));
    return { error: voice.message };
  }

  await storeThumbnail(admin, path, bytes);

  const now = new Date().toISOString();
  const { data: recorded, error: updateError } = await admin
    .from("artworks")
    .update({
      original_path: path,
      image_width: check.width,
      image_height: check.height,
      process_steps: parsed.data.processSteps,
      audio_path: voice ? voice.path : null,
      submitted_at: now,
      edited_at: now,
    })
    .eq("id", work.id)
    .eq("created_at", work.created_at)
    .is("original_path", null)
    .select("id");
  if (updateError) return failed("finish: record upload", updateError);
  if (recorded.length === 0) {
    // The same request twice at once: the other one recorded it. Otherwise a retry has taken the draft over.
    const { data: now } = await admin.from("artworks").select("original_path").eq("id", work.id).maybeSingle();
    return now?.original_path ? { code: work.code } : { error: TRY_LATER };
  }
  // Nothing public changes: the work is pending, and only approving it (P3.3) refreshes the exhibition.
  return { code: work.code };
}

/**
 * Each drawing-process photo the browser said it sent (QV.4): there, a picture checkImage accepts, and of the
 * finished picture's shape, since its steps play on top of it. Null when all are.
 */
async function checkProcessPhotos(
  admin: AdminClient,
  ownerId: string,
  artworkId: string,
  steps: number,
  picture: { width: number; height: number },
): Promise<ProcessProblem | null> {
  for (let step = 1; step <= steps; step++) {
    const { data: file, error } = await admin.storage.from(BUCKET).download(processPath(ownerId, artworkId, step));
    if (error || !file) {
      failed("finish: download a process photo", error);
      return "missing";
    }
    const check = await checkImage(new Uint8Array(await file.arrayBuffer()), PROCESS_TYPE, MIN_PROCESS_SIDE);
    if (!check.ok || !sameShape(check, picture)) return "refused";
  }
  return null;
}

/** The recording the browser said it sent (3D.7): there, and a recording of that type by its first bytes and size. */
async function checkRecording(
  admin: AdminClient,
  ownerId: string,
  artworkId: string,
  type: VoiceType,
): Promise<{ ok: true; path: string } | { ok: false; message: string }> {
  const path = voicePath(ownerId, artworkId, type);
  const { data: file, error } = await admin.storage.from(BUCKET).download(path);
  if (error || !file) {
    failed("finish: download the recording", error);
    return { ok: false, message: "Bản ghi âm chưa tải lên được, em gửi lại nhé." };
  }
  const check = checkVoice(new Uint8Array(await file.arrayBuffer()), type);
  return check.ok ? { ok: true, path } : check;
}

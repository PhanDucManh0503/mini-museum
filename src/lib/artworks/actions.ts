"use server";

import { z } from "zod";
import { checkSubmissionLimit } from "@/lib/limits";
import { adminSupabase } from "@/lib/supabase/admin";
import { listFiles } from "@/lib/supabase/storage";
import { checkImage } from "./check-image";
import { newArtworkCode } from "./codes";
import { ORIGINALS_BUCKET as BUCKET, failed, poster, storeThumbnail, type AdminClient } from "./posting";
import { MAX_PROCESS_PHOTOS, processCountSchema } from "./process";
import { checkProcessUploads, processUploadLinks, type UploadLink } from "./process-uploads";
import { IMAGE_TYPES, originalPath, submissionSchema, type ImageType } from "./submission";

/**
 * Posting a drawing (P2.4), in two steps so the picture goes straight from the browser to storage, not through
 * Vercel (which caps a request at about 4.5 MB). See docs/IMAGE-STORAGE.md, "Luồng: học sinh đăng tranh".
 *
 * 1. startSubmission: checks the account, the form and the daily limit, writes a pending row and returns signed
 *    links that can each upload one file, to one path the server chose: the picture, and the aligned photos of the
 *    drawing's process if the student added some (QV.3, process.ts).
 * 2. The browser uploads the files with those links.
 * 3. finishSubmission: opens the files, checks them, and records them. Only then does the work count as sent.
 *
 * Both write with the secret key (students cannot write to `artworks`), so every check happens here first.
 * AI checks (src/lib/ai) are not called on students' drawings until D6 is decided and the rules page says so.
 */

export type StartResult =
  | { error: string }
  | { artworkId: string; path: string; token: string; process: UploadLink[] };
export type FinishResult = { error: string } | { code: string };

export async function startSubmission(fields: Record<string, string>): Promise<StartResult> {
  const who = await poster();
  if ("error" in who) return who;
  const { profile } = who;

  const parsed = submissionSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { title, theme, medium, fandom, description, imageType } = parsed.data;
  const processCount = processCountSchema.safeParse(fields.processCount ?? "0");
  if (!processCount.success) return { error: processCount.error.issues[0].message };

  const admin = adminSupabase();
  if (!admin) return failed("start: SUPABASE_SECRET_KEY is not set");
  const limit = await checkSubmissionLimit(profile.id);
  if (!limit.ok) return { error: limit.message };

  const details = { title, theme, medium: medium ?? null, fandom: fandom ?? null, description: description ?? null };

  // An earlier attempt that never finished uploading (closed tab, lost signal): reuse it rather than pile up rows.
  const { data: draft, error: draftError } = await admin
    .from("artworks")
    .select("id")
    .eq("owner_id", profile.id)
    .is("original_path", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (draftError) return failed("start: find draft", draftError);

  let artworkId: string;
  if (draft) {
    artworkId = draft.id;
    const { error } = await admin.from("artworks").update(details).eq("id", artworkId);
    if (error) return failed("start: update draft", error);
    // Files that arrived but were never checked may sit there (a picture maybe of another type, process photos):
    // nothing uses a draft's files, so start clean.
    const listed = await listFiles(admin, BUCKET, `${profile.id}/${artworkId}`);
    if ("files" in listed && listed.files.length > 0) await admin.storage.from(BUCKET).remove(listed.files);
  } else {
    const created = await insertWithNewCode(admin, { ...details, owner_id: profile.id });
    if ("error" in created) return created;
    artworkId = created.id;
  }

  // upsert: a retry after a failed upload may write the same path again. Supabase keeps the link valid for 2 hours.
  const path = originalPath(profile.id, artworkId, imageType);
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: true });
  if (error || !data) return failed("start: signed upload link", error);
  const process = await processUploadLinks(admin, profile.id, artworkId, processCount.data);
  if ("error" in process) return process;
  return { artworkId, path, token: data.token, process: process.links };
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
  processPaths: z.array(z.string()).max(MAX_PROCESS_PHOTOS),
});

/** `processPaths`: the frames' paths startSubmission gave, in the order the student set. */
export async function finishSubmission(
  artworkId: string,
  imageType: string,
  processPaths: string[] = [],
): Promise<FinishResult> {
  const who = await poster();
  if ("error" in who) return who;
  const { profile } = who;

  const parsed = finishSchema.safeParse({ artworkId, imageType, processPaths });
  if (!parsed.success) return failed("finish: bad artworkId, imageType or processPaths");
  const admin = adminSupabase();
  if (!admin) return failed("finish: SUPABASE_SECRET_KEY is not set");

  // Only the student's own work, found by id and owner together.
  const { data: work, error } = await admin
    .from("artworks")
    .select("id, code, original_path")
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

  const path = originalPath(profile.id, work.id, parsed.data.imageType);
  const { data: file, error: downloadError } = await admin.storage.from(BUCKET).download(path);
  if (downloadError || !file) {
    failed("finish: download", downloadError);
    return { error: "Ảnh chưa tải lên xong, em thử gửi lại nhé." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = await checkImage(bytes, parsed.data.imageType);
  if (!check.ok) {
    await admin.storage.from(BUCKET).remove([path]);
    return { error: check.message };
  }

  const frames = await checkProcessUploads(admin, profile.id, work.id, parsed.data.processPaths, check);
  if (!frames.ok) return { error: frames.error };

  await storeThumbnail(admin, path, bytes);

  const { error: updateError } = await admin
    .from("artworks")
    .update({
      original_path: path,
      image_width: check.width,
      image_height: check.height,
      process_paths: parsed.data.processPaths.length > 0 ? parsed.data.processPaths : null,
      submitted_at: new Date().toISOString(),
    })
    .eq("id", work.id)
    .is("original_path", null);
  if (updateError) return failed("finish: record upload", updateError);
  // Nothing public changes: the work is pending, and only approving it (P3.3) refreshes the exhibition.
  return { code: work.code };
}

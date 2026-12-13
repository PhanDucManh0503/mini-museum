"use server";

import { z } from "zod";
import { getCurrentProfile, type Profile } from "@/lib/auth/session";
import { checkSubmissionLimit } from "@/lib/limits";
import { adminSupabase } from "@/lib/supabase/admin";
import { checkImage } from "./check-image";
import { newArtworkCode } from "./codes";
import { makeThumbnail, thumbPath } from "./thumbnail";
import { IMAGE_TYPES, originalPath, submissionSchema, type ImageType } from "./submission";

/**
 * Posting a drawing (P2.4), in two steps so the picture goes straight from the browser to storage, not through
 * Vercel (which caps a request at about 4.5 MB). See docs/IMAGE-STORAGE.md, "Luồng: học sinh đăng tranh".
 *
 * 1. startSubmission: checks the account, the form and the daily limit, writes a pending row and returns a signed
 *    link that can upload one file, to one path the server chose.
 * 2. The browser uploads the picture with that link.
 * 3. finishSubmission: opens the file, checks it, and records it. Only then does the work count as sent.
 *
 * Both write with the secret key (students cannot write to `artworks`), so every check happens here first.
 * AI checks (src/lib/ai) are not called on students' drawings until D6 is decided and the rules page says so.
 */

const BUCKET = "originals";
const TRY_LATER = "Chưa gửi được, em thử lại sau ít phút nhé.";

/**
 * The student only sees TRY_LATER; the real reason goes to the server log (the `npm run dev` terminal, Vercel's
 * logs). Only the step and Supabase's error: no ids, paths or form text, which could identify a child.
 */
function failed(step: string, error?: { message: string; code?: string } | null): { error: string } {
  console.error(`[submit] ${step} failed`, error ? `${error.code ?? ""} ${error.message}`.trim() : "");
  return { error: TRY_LATER };
}

export type StartResult = { error: string } | { artworkId: string; path: string; token: string };
export type FinishResult = { error: string } | { code: string };

/** The account may post only once a teacher has confirmed it (D5). */
async function poster(): Promise<{ profile: Profile } | { error: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Em cần đăng nhập lại rồi gửi tranh." };
  if (profile.status === "pending") return { error: "Tài khoản của em đang chờ giáo viên xác nhận nên chưa đăng được tranh." };
  if (profile.status === "locked") return { error: "Tài khoản đang bị khoá nên chưa đăng được tranh." };
  return { profile };
}

export async function startSubmission(fields: Record<string, string>): Promise<StartResult> {
  const who = await poster();
  if ("error" in who) return who;
  const { profile } = who;

  const parsed = submissionSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { title, theme, medium, fandom, description, imageType } = parsed.data;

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
    // A file that arrived but was never checked may sit there, maybe of another type: start clean.
    const originals = (Object.keys(IMAGE_TYPES) as ImageType[]).map((t) => originalPath(profile.id, artworkId, t));
    const leftovers = [...originals, thumbPath(originals[0])];
    await admin.storage.from(BUCKET).remove(leftovers);
  } else {
    const created = await insertWithNewCode(admin, { ...details, owner_id: profile.id });
    if ("error" in created) return created;
    artworkId = created.id;
  }

  // upsert: a retry after a failed upload may write the same path again. Supabase keeps the link valid for 2 hours.
  const path = originalPath(profile.id, artworkId, imageType);
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: true });
  if (error || !data) return failed("start: signed upload link", error);
  return { artworkId, path, token: data.token };
}

/** Inserts a pending work with a fresh code, trying again if the code is taken. */
async function insertWithNewCode(
  admin: NonNullable<ReturnType<typeof adminSupabase>>,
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
});

export async function finishSubmission(artworkId: string, imageType: string): Promise<FinishResult> {
  const who = await poster();
  if ("error" in who) return who;
  const { profile } = who;

  const parsed = finishSchema.safeParse({ artworkId, imageType });
  if (!parsed.success) return failed("finish: bad artworkId or imageType");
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

  // The small picture for "Tác phẩm của tôi" (P2.5). Not worth failing the submission over: the list then shows
  // "no preview" for this work.
  try {
    const thumb = await makeThumbnail(bytes);
    const { error: thumbError } = await admin.storage
      .from(BUCKET)
      .upload(thumbPath(path), thumb, { contentType: "image/webp", upsert: true });
    if (thumbError) failed("finish: upload thumbnail", thumbError);
  } catch (e) {
    failed("finish: make thumbnail", e instanceof Error ? e : null);
  }

  const { error: updateError } = await admin
    .from("artworks")
    .update({
      original_path: path,
      image_width: check.width,
      image_height: check.height,
      submitted_at: new Date().toISOString(),
    })
    .eq("id", work.id)
    .is("original_path", null);
  if (updateError) return failed("finish: record upload", updateError);
  // Nothing public changes: the work is pending, and only approving it (P3.3) refreshes the exhibition.
  return { code: work.code };
}

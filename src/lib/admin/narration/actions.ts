"use server";

import { refresh } from "next/cache";
import { currentAdmin } from "@/lib/admin/access";
import { isVoice } from "@/lib/ai/providers";
import { speakNarration } from "@/lib/ai";
import { fetchNarrations, narrationAudioUrl } from "@/lib/artworks/narrations";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { ArtworkCodeSchema } from "@/lib/artworks/schema";
import { serverSupabase, supabaseConfig } from "@/lib/supabase/server";
import { deleteAudio, saveNarration, startAudioUpload, storeAudio } from "./apply";
import { audioFileProblem, isAudioPathOf, NARRATION_MAX, readNarrationForm } from "./form";

const NOT_ADMIN = "Chỉ tài khoản admin mới sửa được thuyết minh.";

/**
 * Step one of adding a recording (P3.7): a signed link for the admin's browser to upload the file straight to storage
 * (a Server Action would not take a file this big). The file is the work's only once the commentary is saved.
 */
export async function startAudioUploadAction(
  code: unknown,
  file: { type: string; size: number },
): Promise<{ path: string; token: string } | { error: string }> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const work = ArtworkCodeSchema.safeParse(code);
  if (!work.success) return { error: "Mã tranh không đúng, tải lại trang." };
  const problem = audioFileProblem(file);
  if (problem) return { error: problem };
  const supabase = await serverSupabase();
  const started = supabase ? await startAudioUpload(supabase, work.data, file.type) : { error: "no Supabase" };
  if ("error" in started) {
    console.error("[narration] could not start an upload", started.error);
    return { error: "Chưa tải file lên được, thử lại sau ít phút." };
  }
  return started;
}

/**
 * The AI voice reading the Vietnamese commentary (3D.8), kept as a new file of the work's for the admin to hear. Like
 * a picked file it is the work's only once saved. `replacing` is the voice made just before and not saved: it is
 * deleted, so trying several voices leaves one file behind at most.
 */
export async function makeAiVoiceAction(
  code: unknown,
  text: unknown,
  voice: unknown,
  replacing: unknown,
): Promise<{ path: string; url: string } | { error: string }> {
  const admin = await currentAdmin();
  if (!admin) return { error: NOT_ADMIN };
  const work = ArtworkCodeSchema.safeParse(code);
  if (!work.success) return { error: "Mã tranh không đúng, tải lại trang." };
  const words = typeof text === "string" ? text.trim() : "";
  if (!words) return { error: "Viết lời thuyết minh tiếng Việt trước, AI đọc lời đó." };
  if (words.length > NARRATION_MAX) return { error: `Lời thuyết minh dài quá ${NARRATION_MAX} ký tự.` };
  if (!isVoice(voice)) return { error: "Chọn lại giọng đọc." };
  const supabase = await serverSupabase();
  const config = supabaseConfig();
  if (!supabase || !config) return { error: "Chưa tạo được giọng đọc, thử lại sau ít phút." };

  const spoken = await speakNarration(admin.id, words, voice);
  if (spoken === "over-limit") return { error: "Hôm nay đã tạo nhiều giọng đọc rồi, mai thử tiếp nhé." };
  if (!spoken) return { error: "Chưa tạo được giọng đọc (AI chưa bật hoặc đang bận), thử lại sau ít phút." };
  if (!spoken.ok) {
    return {
      error:
        spoken.error === "refused"
          ? "AI không đọc lời này. Xem lại lời thuyết minh."
          : "AI trả về file không dùng được, thử lại.",
    };
  }
  const problem = audioFileProblem({ type: spoken.type, size: spoken.audio.length });
  if (problem) return { error: "Lời dài quá nên file giọng đọc vượt 10 MB: chia ngắn lời thuyết minh." };
  const stored = await storeAudio(supabase, work.data, { bytes: spoken.audio, type: spoken.type });
  if ("error" in stored) {
    console.error("[narration] could not keep the AI voice", stored.error);
    return { error: "Chưa lưu được file giọng đọc, thử lại sau ít phút." };
  }

  if (typeof replacing === "string" && replacing !== stored.path && isAudioPathOf(work.data, replacing)) {
    await deleteUnsaved(supabase, work.data, replacing);
  }
  return { path: stored.path, url: narrationAudioUrl(config.url, stored.path) };
}

/**
 * Deletes a file made for a commentary that does not use it. When that cannot be checked, the file stays: it costs a
 * little storage, and the answer the admin waits for matters more.
 */
async function deleteUnsaved(supabase: Parameters<typeof deleteAudio>[0], code: string, path: string): Promise<void> {
  try {
    const kept = (await fetchNarrations(code)).get(code)?.audioPath;
    if (path !== kept) await deleteAudio(supabase, [path]);
  } catch (e) {
    console.error("[narration] unsaved audio not checked", e instanceof Error ? e.message : e);
  }
}

export type NarrationState = { error?: string; saved?: string; base?: string };

/** Saves a work's commentary, or goes back to its own. See ./apply.ts. */
export async function saveNarrationAction(form: FormData): Promise<NarrationState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readNarrationForm(form);
  if ("error" in read) return read;
  const { narration } = read;
  const supabase = await serverSupabase();
  if (!supabase) return { error: "Chưa lưu được, thử lại sau ít phút." };

  const result = await saveNarration(supabase, narration);
  if (!result.ok) {
    // A file uploaded for this save: nothing else knows its new, random path, and the next save uploads it again. An AI
    // voice is not made again (it costs, and the page still plays it), so it waits for the next try.
    const tryAgain = result.reason === "failed" || result.reason === "invalid";
    const keep = tryAgain && form.get("audioKind") === "ai";
    if (narration.audioPath && !keep) await deleteUnsaved(supabase, narration.code, narration.audioPath);
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        error:
          "Thuyết minh của tranh này vừa được người khác lưu nên chưa lưu bản này. Chép lại lời vừa viết nếu cần, " +
          "rồi tải lại trang để sửa tiếp trên bản mới.",
      };
    }
    if (result.reason === "no_file") {
      return { error: "File ghi âm chưa có trong kho: chọn lại file hoặc tạo lại giọng đọc AI, rồi lưu." };
    }
    if (result.reason === "invalid") return { error: "Thuyết minh có chỗ chưa hợp lệ, kiểm tra lại." };
    console.error("[narration] save failed", result.error);
    return { error: "Chưa lưu được, thử lại sau ít phút." };
  }
  if (result.replacedAudio) await deleteAudio(supabase, [result.replacedAudio]);

  // The commentary shows on the work's page, at its tour stop and in the 3D room.
  publicPagesChanged();
  refresh();
  return {
    saved: narration.reset
      ? "Đã dùng lại thuyết minh gốc của tranh."
      : "Đã lưu. Trang tranh, tour và phòng 3D đã dùng thuyết minh mới.",
    base: result.savedAt ?? "",
  };
}

"use server";

import { refresh, updateTag } from "next/cache";
import { currentAdmin } from "@/lib/admin/access";
import { fetchNarrations } from "@/lib/artworks/narrations";
import { ARTWORKS_CACHE_TAG } from "@/lib/artworks/repository";
import { ArtworkCodeSchema } from "@/lib/artworks/schema";
import { serverSupabase } from "@/lib/supabase/server";
import { deleteAudio, saveNarration, startAudioUpload } from "./apply";
import { audioFileProblem, readNarrationForm } from "./form";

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
    // A file uploaded for this save and not kept: nothing else knows its new, random path.
    const kept = (await fetchNarrations(narration.code)).get(narration.code)?.audioPath;
    if (narration.audioPath && narration.audioPath !== kept) await deleteAudio(supabase, [narration.audioPath]);
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        error:
          "Thuyết minh của tranh này vừa được người khác lưu nên chưa lưu bản này. Chép lại lời vừa viết nếu cần, " +
          "rồi tải lại trang để sửa tiếp trên bản mới.",
      };
    }
    if (result.reason === "no_file") return { error: "File ghi âm chưa tải lên xong, chọn lại file rồi lưu." };
    if (result.reason === "invalid") return { error: "Thuyết minh có chỗ chưa hợp lệ, kiểm tra lại." };
    console.error("[narration] save failed", result.error);
    return { error: "Chưa lưu được, thử lại sau ít phút." };
  }
  if (result.replacedAudio) await deleteAudio(supabase, [result.replacedAudio]);

  // The commentary shows on the work's page, at its tour stop and in the 3D room.
  updateTag(ARTWORKS_CACHE_TAG);
  refresh();
  return {
    saved: narration.reset
      ? "Đã dùng lại thuyết minh gốc của tranh."
      : "Đã lưu. Trang tranh, tour và phòng 3D đã dùng thuyết minh mới.",
    base: result.savedAt ?? "",
  };
}

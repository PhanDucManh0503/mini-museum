import type { SupabaseClient } from "@supabase/supabase-js";
import { NARRATION_BUCKET } from "@/lib/artworks/buckets";
import { audioPath, type NarrationForm } from "./form";

/**
 * Changes to a work's commentary (P3.7), as the signed-in admin: the storage policies and admin_save_narration() in
 * supabase/schema.sql check again that they are an admin.
 */

/**
 * A signed link for the browser to upload one audio file to a new path of the work's, made as the admin (only admins
 * may add to the bucket). The file is not the work's until the commentary is saved with its path.
 */
export async function startAudioUpload(
  supabase: Pick<SupabaseClient, "storage">,
  code: string,
  type: string,
  id: string = crypto.randomUUID(),
): Promise<{ path: string; token: string } | { error: string }> {
  const path = audioPath(code, type, id);
  const { data, error } = await supabase.storage.from(NARRATION_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: error?.message ?? "no upload link" };
  return { path, token: data.token };
}

/**
 * Keeps audio the server made (the AI voice, 3D.8) at a new path of the work's, as the admin. Like an upload, it is
 * not the work's until the commentary is saved with its path.
 */
export async function storeAudio(
  supabase: Pick<SupabaseClient, "storage">,
  code: string,
  audio: { bytes: Uint8Array; type: string },
  id: string = crypto.randomUUID(),
): Promise<{ path: string } | { error: string }> {
  const path = audioPath(code, audio.type, id);
  const { error } = await supabase.storage
    .from(NARRATION_BUCKET)
    .upload(path, audio.bytes, { contentType: audio.type, upsert: false });
  if (error) return { error: error.message };
  return { path };
}

export type SaveNarrationResult =
  | { ok: true; savedAt: string | null; replacedAudio: string | null }
  | { ok: false; reason: "not_allowed" }
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "no_file" }
  | { ok: false; reason: "failed"; error: string };

/** Saves the commentary, or goes back to the work's own (`reset`), in one call that also writes audit_log. */
export async function saveNarration(
  supabase: Pick<SupabaseClient, "rpc">,
  form: NarrationForm,
): Promise<SaveNarrationResult> {
  const { data, error } = await supabase.rpc("admin_save_narration", {
    work_code: form.code,
    narration: form.narration,
    narration_en: form.narrationEn,
    audio_path: form.audioPath,
    base: form.base || null,
    reset: form.reset,
    // Left out when not asked for, so other saves work before schema.sql has run again (P1.19).
    ...(form.dropOwnAudio && { drop_own_audio: true }),
  });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    if (error.code === "40001") return { ok: false, reason: "stale" };
    if (error.code === "P0002") return { ok: false, reason: "no_file" };
    // 22023: a code the function refused; 23514: a check on the table (the form checks the same first).
    if (error.code === "22023" || error.code === "23514") return { ok: false, reason: "invalid" };
    return { ok: false, reason: "failed", error: error.message };
  }
  const result = data as { saved_at?: unknown; replaced_audio?: unknown } | null;
  if (!result || typeof result !== "object") return { ok: false, reason: "failed", error: "no answer" };
  const text = (v: unknown) => (typeof v === "string" ? v : null);
  return { ok: true, savedAt: text(result.saved_at), replacedAudio: text(result.replaced_audio) };
}

/**
 * Deletes audio files no commentary uses any more: the one a save replaced, or one uploaded for a save that failed.
 * A file left behind costs a little storage and nothing else, so a failure is only logged.
 */
export async function deleteAudio(supabase: Pick<SupabaseClient, "storage">, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(NARRATION_BUCKET).remove(paths);
  if (error) console.error("[narration] could not delete old audio", paths, error.message);
}

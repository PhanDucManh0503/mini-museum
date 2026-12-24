import { z } from "zod";
import { ArtworkCodeSchema } from "@/lib/artworks/schema";

/** Match `narrations` and the narrations bucket in supabase/schema.sql. */
export const NARRATION_MAX = 3000;
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/** The audio types the bucket takes, and the file extension each is saved with. */
export const AUDIO_TYPES: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
};

/** What is wrong with an audio file before it is uploaded, in words for the admin; null when it can go. */
export function audioFileProblem(file: { type: string; size: number }): string | null {
  if (!AUDIO_TYPES[file.type]) {
    return "File này không phải âm thanh dùng được: chọn file MP3, M4A, AAC, OGG, WEBM hoặc WAV.";
  }
  if (file.size === 0) return "File rỗng.";
  if (file.size > MAX_AUDIO_BYTES) return "File lớn quá 10 MB. Xuất lại dạng MP3 thì nhẹ hơn nhiều.";
  return null;
}

/** A new path for a work's audio file: a new name every time, so a saved file is never replaced (and is cached). */
export function audioPath(code: string, type: string, id: string): string {
  return `${code}/${id.toLowerCase()}.${AUDIO_TYPES[type]}`;
}

/** Whether a path is one of this work's audio files, as audioPath makes them (the database checks the same). */
export function isAudioPathOf(code: string, path: string): boolean {
  return new RegExp(`^${code}/[a-z0-9-]{1,64}\\.(mp3|m4a|aac|ogg|webm|wav)$`).test(path);
}

const text = (what: string) =>
  z.string().trim().max(NARRATION_MAX, `${what} dài quá ${NARRATION_MAX} ký tự.`);

/**
 * The commentary as /admin/narration saves it: the texts ("" for none) and the audio file's path ("" for none), or
 * `reset` to go back to the work's own. `dropOwnAudio`: with no file, the work's own recording stops playing too. `base` is when the commentary the admin started from was saved ("" for none).
 */
const NarrationFormSchema = z
  .object({
    code: ArtworkCodeSchema,
    narration: text("Lời thuyết minh"),
    narrationEn: text("Lời thuyết minh tiếng Anh"),
    audioPath: z.string().trim(),
    dropOwnAudio: z.boolean(),
    base: z.string().trim(),
    reset: z.boolean(),
  })
  .refine((f) => f.audioPath === "" || isAudioPathOf(f.code, f.audioPath), "File ghi âm không đúng, tải lại trang.");
export type NarrationForm = z.infer<typeof NarrationFormSchema>;

/** Reads the form; the first problem in words for the admin, or what to save. */
export function readNarrationForm(form: FormData): { error: string } | { narration: NarrationForm } {
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const parsed = NarrationFormSchema.safeParse({
    code: field("code"),
    narration: field("narration"),
    narrationEn: field("narrationEn"),
    audioPath: field("audioPath"),
    dropOwnAudio: field("dropOwnAudio") === "1",
    base: field("base"),
    reset: field("reset") === "1",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return { narration: parsed.data };
}

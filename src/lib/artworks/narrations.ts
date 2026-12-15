/**
 * Commentaries as admins set them on /admin/narration (P3.7), stored in the `narrations` table (supabase/schema.sql)
 * with their audio files in the public `narrations` bucket. A stored commentary replaces the work's own (imported
 * with it, or what the student wrote) whole; works with none keep their own. Read as an anonymous visitor, like the tour.
 */
import { z } from "zod";
import { anonSupabase, supabaseConfig } from "@/lib/supabase/server";
import { NARRATION_BUCKET } from "./buckets";
import { ArtworkCodeSchema, type Artwork } from "./schema";

export type StoredNarration = {
  narration?: string;
  narrationEn?: string;
  /** The file's path in the bucket, and its public link. */
  audioPath?: string;
  audioUrl?: string;
  /** When it was saved, exactly as the database wrote it: the next save's `base` (see StoredTour). */
  updatedAt: string;
};

const NarrationRowSchema = z.object({
  code: ArtworkCodeSchema,
  narration: z.string().max(3000).nullable(),
  narration_en: z.string().max(3000).nullable(),
  audio_path: z.string().nullable(),
  updated_at: z.string(),
});

/** The link of a file in the narrations bucket. */
export function narrationAudioUrl(supabaseUrl: string, path: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/${NARRATION_BUCKET}/${path}`;
}

/** Rows of `narrations` by code. A row that does not fit is left out (and logged): the work keeps its own. */
export function readNarrationRows(rows: unknown[], supabaseUrl: string): Map<string, StoredNarration> {
  const byCode = new Map<string, StoredNarration>();
  for (const row of rows) {
    const parsed = NarrationRowSchema.safeParse(row);
    if (!parsed.success) {
      console.error("[narrations] row left out:", parsed.error.issues[0]?.message);
      continue;
    }
    const r = parsed.data;
    byCode.set(r.code, {
      narration: r.narration ?? undefined,
      narrationEn: r.narration_en ?? undefined,
      audioPath: r.audio_path ?? undefined,
      audioUrl: r.audio_path ? narrationAudioUrl(supabaseUrl, r.audio_path) : undefined,
      updatedAt: r.updated_at,
    });
  }
  return byCode;
}

/** The work with its stored commentary in place of its own; unchanged when it has none. */
export function withNarration<A extends Artwork>(artwork: A, stored: StoredNarration | undefined): A {
  if (!stored) return artwork;
  return { ...artwork, narration: stored.narration, narrationEn: stored.narrationEn, audioUrl: stored.audioUrl };
}

const COLUMNS = "code, narration, narration_en, audio_path, updated_at";

/**
 * Every stored commentary, or one work's. Empty when Supabase is not configured or schema.sql was not run again. A
 * failed read throws rather than answering "none": a cached empty answer would put back old commentaries for hours.
 */
export async function fetchNarrations(code?: string): Promise<Map<string, StoredNarration>> {
  const config = supabaseConfig();
  const supabase = anonSupabase();
  if (!config || !supabase) return new Map();
  const query = supabase.from("narrations").select(COLUMNS);
  const { data, error } = code ? await query.eq("code", code) : await query;
  if (error && missingTable(error)) return new Map();
  if (error) throw new Error(`Could not read the narrations: ${error.message}`);
  return readNarrationRows(data ?? [], config.url);
}

/** PGRST205 / 42P01: the project has not run the P3.7 part of supabase/schema.sql yet; works keep their own. */
function missingTable(error: { code?: string }): boolean {
  if (error.code !== "PGRST205" && error.code !== "42P01") return false;
  console.warn("[narrations] the narrations table is missing: run supabase/schema.sql again (P3.7)");
  return true;
}

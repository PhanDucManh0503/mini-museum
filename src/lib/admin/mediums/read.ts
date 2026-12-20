import { z } from "zod";
import { newest } from "@/lib/admin/themes/read";
import { serverSupabase } from "@/lib/supabase/server";
import type { MediumRow } from "./form";

/**
 * What uses a medium: works (any status, drafts too) and those of them on show, and students' edits of works (waiting
 * for review, or refused and kept for the student to read). A medium with any of these cannot be deleted.
 */
export type MediumCounts = { works: number; onShow: number; edits: number };

export type MediumsEditor = {
  rows: MediumRow[];
  /** The newest change to the list: the next save's base; null for an empty list. */
  base: string | null;
  counts: Record<string, MediumCounts>;
};

const MediumTableRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  label_en: z.string(),
  ai_hint: z.string(),
  looking: z.string().nullable(),
  looking_en: z.string().nullable(),
  accepting: z.boolean(),
  updated_at: z.string(),
});

/** `mediums` rows, in their order, as the page edits them, with the base; null when one does not fit. */
export function toMediumRows(data: unknown[]): { rows: MediumRow[]; base: string | null } | null {
  const parsed = z.array(MediumTableRowSchema).safeParse(data);
  if (!parsed.success) return null;
  return {
    rows: parsed.data.map((r) => ({
      id: r.id,
      label: r.label,
      en: r.label_en,
      aiHint: r.ai_hint,
      looking: r.looking ?? "",
      lookingEn: r.looking_en ?? "",
      accepting: r.accepting,
      isNew: false,
    })),
    base: newest(parsed.data.map((r) => r.updated_at)),
  };
}

/**
 * What /admin/mediums starts from: every medium read fresh, never from the cache, so an admin never edits an old
 * copy, and what uses each. Null without Supabase or when a read fails. Call after requireAdmin().
 */
export async function loadMediumsEditor(): Promise<MediumsEditor | null> {
  const supabase = await serverSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("mediums")
    .select("id, label, label_en, ai_hint, looking, looking_en, accepting, updated_at")
    .order("position")
    .order("id");
  if (error) {
    console.error("[mediums] read failed", error.message);
    return null;
  }
  const read = toMediumRows((data ?? []) as unknown[]);
  if (!read) {
    console.error("[mediums] a row does not fit");
    return null;
  }

  // Counted in the database: PostgREST returns at most 1000 rows, more works than that would be cut off.
  const count = async (table: "artworks" | "artwork_edits", id: string, onShow = false) => {
    let query = supabase
      .from(table)
      .select(table === "artworks" ? "id" : "artwork_id", { count: "exact", head: true })
      .eq("medium", id);
    if (onShow) query = query.eq("status", "approved");
    const { count, error } = await query;
    if (error) throw new Error(`Could not count the works of ${id}: ${error.message}`);
    return count ?? 0;
  };
  const counts: Record<string, MediumCounts> = {};
  try {
    await Promise.all(
      read.rows.map(async ({ id }) => {
        const [works, onShow, edits] = await Promise.all([
          count("artworks", id),
          count("artworks", id, true),
          count("artwork_edits", id),
        ]);
        counts[id] = { works, onShow, edits };
      }),
    );
  } catch (e) {
    console.error("[mediums]", e instanceof Error ? e.message : e);
    return null;
  }
  return { ...read, counts };
}

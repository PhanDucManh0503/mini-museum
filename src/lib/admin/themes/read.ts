import { z } from "zod";
import { serverSupabase } from "@/lib/supabase/server";
import type { SectionRow } from "./form";

/**
 * How many works a section holds: all of them (any status), those on show, and students' edits of works (waiting for
 * review, or refused and kept for the student to read). A section with any of these cannot be deleted.
 */
export type SectionCounts = { works: number; onShow: number; edits: number };

export type SectionsEditor = {
  rows: SectionRow[];
  /** The newest change to the list: the next save's base. */
  base: string;
  counts: Record<string, SectionCounts>;
};

const ThemeRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  label_en: z.string(),
  description: z.string().nullable(),
  letter: z.string(),
  palette: z.string(),
  accepting: z.boolean(),
  updated_at: z.string(),
});

/**
 * The newest of Postgres times as PostgREST writes them ("2026-12-19T03:21:14.236999+00:00"), kept as written: a
 * Date has only milliseconds, and the save compares to the microsecond.
 */
export function newest(times: string[]): string | null {
  const key = (t: string) => {
    const fraction = /\.(\d+)/.exec(t)?.[1] ?? "";
    return [Date.parse(t), Number(fraction.padEnd(6, "0").slice(0, 6))] as const;
  };
  let best: string | null = null;
  for (const t of times) {
    if (best === null) best = t;
    else {
      const [a, b] = [key(t), key(best)];
      if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) best = t;
    }
  }
  return best;
}

/** `themes` rows, in their order, as the page edits them, with the base; null when one does not fit. */
export function toSectionRows(data: unknown[]): { rows: SectionRow[]; base: string } | null {
  const parsed = z.array(ThemeRowSchema).safeParse(data);
  if (!parsed.success) return null;
  const base = newest(parsed.data.map((r) => r.updated_at));
  if (base === null) return null;
  return {
    rows: parsed.data.map((r) => ({
      id: r.id,
      label: r.label,
      en: r.label_en,
      description: r.description ?? "",
      letter: r.letter,
      palette: r.palette,
      accepting: r.accepting,
      isNew: false,
    })),
    base,
  };
}

/**
 * What /admin/themes starts from: every section read fresh, never from the cache, so an admin never edits an old
 * copy, and what each holds. Null without Supabase or when a read fails. Call after requireAdmin().
 */
export async function loadSectionsEditor(): Promise<SectionsEditor | null> {
  const supabase = await serverSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("themes")
    .select("id, label, label_en, description, letter, palette, accepting, updated_at")
    .order("position")
    .order("id");
  if (error) {
    console.error("[themes] read failed", error.message);
    return null;
  }
  const read = toSectionRows(data ?? []);
  if (!read) return null;

  // Counted in the database: PostgREST returns at most 1000 rows, more works than that would be cut off.
  const count = async (table: "artworks" | "artwork_edits", id: string, onShow = false) => {
    let query = supabase
      .from(table)
      .select(table === "artworks" ? "id" : "artwork_id", { count: "exact", head: true })
      .eq("theme", id);
    if (onShow) query = query.eq("status", "approved");
    const { count, error } = await query;
    if (error) throw new Error(`Could not count the works of ${id}: ${error.message}`);
    return count ?? 0;
  };
  const counts: Record<string, SectionCounts> = {};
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
  return { ...read, counts };
}

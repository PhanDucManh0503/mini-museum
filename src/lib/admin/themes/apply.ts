import type { SupabaseClient } from "@supabase/supabase-js";
import type { SectionRow } from "./form";

/**
 * Changes to the sections (DB.11) as the signed-in admin, each one call to a function in supabase/schema.sql that
 * checks again that they are an admin and writes audit_log: admin_save_themes(), admin_move_theme_works(),
 * admin_delete_theme().
 */
type Rpc = Pick<SupabaseClient, "rpc">;
type Failed = { ok: false; reason: "not_allowed" } | { ok: false; reason: "failed"; error: string };

export type SaveSectionsResult =
  | { ok: true; savedAt: string }
  | Failed
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "invalid" };

/** Saves the whole list in its order. `base`: the newest change the page was opened with. */
export async function saveSections(supabase: Rpc, rows: SectionRow[], base: string): Promise<SaveSectionsResult> {
  const { data, error } = await supabase.rpc("admin_save_themes", {
    rows: rows.map((r) => ({
      id: r.id,
      label: r.label,
      label_en: r.en,
      ...(r.description && { description: r.description }),
      letter: r.letter,
      palette: r.palette,
      accepting: r.accepting,
      ...(r.isNew && { new: true }),
    })),
    base,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // Someone saved, added or deleted a section since the page was read.
    if (error.code === "40001") return { ok: false, reason: "stale" };
    // 22023: refused by the function; 23514, 23502, 23505: a check on the table (the form checks the same first).
    if (["22023", "23514", "23502", "23505"].includes(error.code)) return { ok: false, reason: "invalid" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "string") return { ok: false, reason: "failed", error: "no time returned" };
  return { ok: true, savedAt: data };
}

export type MoveWorksResult = { ok: true; moved: number } | Failed | { ok: false; reason: "missing" };

/** Moves every work of section `from`, and its edits waiting for review, to section `to`. */
export async function moveSectionWorks(supabase: Rpc, from: string, to: string): Promise<MoveWorksResult> {
  const { data, error } = await supabase.rpc("admin_move_theme_works", { from_id: from, to_id: to });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // P0002: a section that is gone; 22023: the same section twice.
    if (error.code === "P0002" || error.code === "22023") return { ok: false, reason: "missing" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "number") return { ok: false, reason: "failed", error: "no count returned" };
  return { ok: true, moved: data };
}

export type DeleteSectionResult =
  | { ok: true }
  | Failed
  | { ok: false; reason: "has_works" }
  | { ok: false; reason: "last_open" }
  | { ok: false; reason: "missing" };

/** Deletes a section with no works, nor edits waiting for review. */
export async function deleteSection(supabase: Rpc, id: string): Promise<DeleteSectionResult> {
  const { error } = await supabase.rpc("admin_delete_theme", { theme_id: id });
  if (!error) return { ok: true };
  if (error.code === "42501") return { ok: false, reason: "not_allowed" };
  // Refused by the function, or by the foreign key when a student posted into it just then.
  if (error.code === "23503") return { ok: false, reason: "has_works" };
  if (error.code === "P0001") return { ok: false, reason: "last_open" };
  if (error.code === "P0002") return { ok: false, reason: "missing" };
  return { ok: false, reason: "failed", error: error.message };
}

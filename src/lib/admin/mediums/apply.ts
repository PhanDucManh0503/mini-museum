import type { SupabaseClient } from "@supabase/supabase-js";
import type { MediumRow } from "./form";

/**
 * Changes to the mediums (P3.14) as the signed-in admin, each one call to a function in supabase/schema.sql that
 * checks again that they are an admin and writes audit_log: admin_save_mediums(), admin_delete_medium().
 */
type Rpc = Pick<SupabaseClient, "rpc">;
type Failed = { ok: false; reason: "not_allowed" } | { ok: false; reason: "failed"; error: string };

export type SaveMediumsResult =
  | { ok: true; savedAt: string }
  | Failed
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "invalid" };

/** Saves the whole list in its order. `base`: the newest change the page was opened with, null for an empty list. */
export async function saveMediums(supabase: Rpc, rows: MediumRow[], base: string | null): Promise<SaveMediumsResult> {
  const { data, error } = await supabase.rpc("admin_save_mediums", {
    rows: rows.map((r) => ({
      id: r.id,
      label: r.label,
      label_en: r.en,
      ai_hint: r.aiHint,
      ...(r.looking && { looking: r.looking }),
      ...(r.lookingEn && { looking_en: r.lookingEn }),
      accepting: r.accepting,
      ...(r.isNew && { new: true }),
    })),
    base,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // Someone saved, added or deleted a medium since the page was read.
    if (error.code === "40001") return { ok: false, reason: "stale" };
    // 22023: refused by the function; 23514, 23502: a check on the table (the form checks the same first).
    if (["22023", "23514", "23502"].includes(error.code)) return { ok: false, reason: "invalid" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "string") return { ok: false, reason: "failed", error: "no time returned" };
  return { ok: true, savedAt: data };
}

export type DeleteMediumResult =
  | { ok: true }
  | Failed
  | { ok: false; reason: "in_use" }
  | { ok: false; reason: "missing" };

/** Deletes a medium no work and no student's edit uses. */
export async function deleteMedium(supabase: Rpc, id: string): Promise<DeleteMediumResult> {
  const { error } = await supabase.rpc("admin_delete_medium", { medium_id: id });
  if (!error) return { ok: true };
  if (error.code === "42501") return { ok: false, reason: "not_allowed" };
  // Refused by the function, or by the foreign key when a student posted with it just then.
  if (error.code === "23503") return { ok: false, reason: "in_use" };
  if (error.code === "P0002") return { ok: false, reason: "missing" };
  return { ok: false, reason: "failed", error: error.message };
}

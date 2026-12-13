import type { SupabaseClient } from "@supabase/supabase-js";
import { MAIN_TOUR_ID } from "@/lib/artworks/tours";
import type { TourForm } from "./form";

/**
 * Saves the whole tour (P3.6) as the signed-in admin, in one call to admin_save_tour() in supabase/schema.sql, which
 * checks again that they are an admin and that nobody saved since `base`, and writes audit_log.
 */
export type SaveTourResult =
  | { ok: true; savedAt: string }
  | { ok: false; reason: "not_allowed" }
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "failed"; error: string };

export async function saveTour(
  supabase: Pick<SupabaseClient, "rpc">,
  tour: TourForm,
  base: string | null,
): Promise<SaveTourResult> {
  const { data, error } = await supabase.rpc("admin_save_tour", {
    tour_id: MAIN_TOUR_ID,
    title: tour.title,
    intro: tour.intro,
    title_en: tour.titleEn,
    intro_en: tour.introEn,
    // Only what a stop says: empty notes are left out rather than saved as "".
    stops: tour.stops.map((s) => ({
      code: s.code,
      ...(s.note && { note: s.note }),
      ...(s.noteEn && { note_en: s.noteEn }),
    })),
    base,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    if (error.code === "40001") return { ok: false, reason: "stale" };
    // 22023: stops the function refused; 23514: a check on the table (the form checks the same first).
    if (error.code === "22023" || error.code === "23514") return { ok: false, reason: "invalid" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "string") return { ok: false, reason: "failed", error: "no time returned" };
  return { ok: true, savedAt: data };
}

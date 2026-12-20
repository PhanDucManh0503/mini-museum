import type { SupabaseClient } from "@supabase/supabase-js";
import type { SiteSettings } from "@/lib/settings/site";

/**
 * Saves the site's settings (P3.14) as the signed-in admin: one call to admin_save_settings() in supabase/schema.sql,
 * which checks again that they are an admin, saves only on top of the settings the page was opened with, and writes
 * audit_log with what changed.
 */
type Rpc = Pick<SupabaseClient, "rpc">;

export type SaveSettingsResult =
  | { ok: true; savedAt: string }
  | { ok: false; reason: "not_allowed" }
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "failed"; error: string };

/** `base`: when the settings the page was opened with last changed. */
export async function saveSettings(supabase: Rpc, settings: SiteSettings, base: string): Promise<SaveSettingsResult> {
  const { data, error } = await supabase.rpc("admin_save_settings", {
    settings: {
      accepting: settings.accepting,
      notice: settings.notice ?? null,
      notice_en: settings.noticeEn ?? null,
      submissions_per_day: settings.submissionsPerDay,
      ai_budget_usd: settings.aiBudgetUsd,
    },
    base,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // Someone saved the settings since the page was read (P0002: the row is gone, the schema adds it back).
    if (error.code === "40001" || error.code === "P0002") return { ok: false, reason: "stale" };
    // 22023: refused by the function; 23514, 23502: a check on the table (the form checks the same first).
    if (["22023", "23514", "23502"].includes(error.code)) return { ok: false, reason: "invalid" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "string") return { ok: false, reason: "failed", error: "no time returned" };
  return { ok: true, savedAt: data };
}

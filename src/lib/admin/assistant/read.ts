import type { SupabaseClient } from "@supabase/supabase-js";
import { PERIODS, readDbStats, type DbStats, type Period } from "@/lib/admin/stats/read";
import { getSiteSettings, listArtworks } from "@/lib/artworks/repository";
import { assistantData, type AssistantData } from "./data";

/**
 * The fixed queries behind the admin assistant (P4.7): admin_stats() for each period of the statistics page, read as
 * the signed-in admin (the database checks is_admin() again), the works on show and the AI budget (/admin/settings).
 * Null when the numbers cannot be read (e.g. schema.sql not run).
 */
export async function readAssistantData(supabase: SupabaseClient | null): Promise<AssistantData | null> {
  const [stats, works, settings] = await Promise.all([
    Promise.all(PERIODS.map((p) => readDbStats(supabase, p))),
    listArtworks(),
    getSiteSettings(),
  ]);
  if (stats.some((s) => s === null)) return null;
  const byPeriod = Object.fromEntries(PERIODS.map((p, i) => [p, stats[i]])) as Record<Period, DbStats>;
  return assistantData(byPeriod, works, settings.aiBudgetUsd);
}

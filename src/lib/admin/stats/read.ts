import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { changePct } from "./thresholds";

/**
 * The numbers behind the admin dashboard (P3.9, the admin home /admin): what is waiting and how the exhibition is
 * doing. The database adds up what it holds in one call (admin_stats() in supabase/schema.sql); the works on
 * show, the ones imported from Drive included, come from the repository. Everything here is plain functions of those two,
 * so every section, card and the Excel file agree.
 *
 * This file reads them and lines them up in time; ./alerts.ts says what needs doing, ./report.ts shapes each
 * section of the statistics page, ./sheets.ts the Excel file.
 */

/** The periods the statistics page offers, in days ending today. */
export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export function parsePeriod(value: unknown): Period {
  const n = Number(value);
  return PERIODS.find((p) => p === n) ?? 30;
}

/** How many months the monthly table shows. */
export const STATS_MONTHS = 12;

const count = z.number().int().nonnegative();
const at = z.string().nullable();

const DbStatsSchema = z.object({
  now: z.string(),
  today: z.iso.date(),
  since: z.iso.date(),
  days: z.number().int().positive(),
  works_by_status: z.record(z.string(), count),
  period: z.object({ sent: count, sent_prev: count, approved: count, approved_prev: count }),
  waiting: z.object({
    works: z.object({ count, oldest: at, over_24h: count, over_48h: count, flagged: count }),
    accounts: z.object({ count, oldest: at }),
    // Teachers waiting for admin rights (P3.12); missing until schema.sql has run again.
    admin_requests: z.object({ count, oldest: at }).optional(),
    profiles: count,
  }),
  decisions: z.record(z.string(), count),
  review_hours: z.array(z.number()),
  works_by_month: z.array(z.object({ month: z.string(), sent: count, approved: count })),
  views_by_day: z.array(z.object({ day: z.iso.date(), views: count })),
  views_prev: count,
  views_by_code: z.array(z.object({ code: z.string(), recent: count, prev: count, total: count })),
  views_by_code_day: z.array(z.object({ code: z.string(), day: z.iso.date(), views: count })),
  ai_by_month: z.array(z.object({ month: z.string(), checks: count, cost_usd: z.number() })),
  accounts_by_status: z.record(z.string(), count),
});
export type DbStats = z.infer<typeof DbStatsSchema>;

/** The database's numbers, read as the signed-in admin; null when they cannot be read (e.g. schema.sql not run). */
export async function readDbStats(supabase: SupabaseClient | null, days: number = 30): Promise<DbStats | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("admin_stats", { days });
  if (error) {
    console.error("[stats] could not read statistics", error.message);
    return null;
  }
  const parsed = DbStatsSchema.safeParse(data);
  if (!parsed.success) console.error("[stats] unexpected statistics", parsed.error.message);
  return parsed.success ? parsed.data : null;
}

// ─── time ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Every day from `since` to `today` (YYYY-MM-DD), with 0 for days nobody came. */
export function everyDay(since: string, today: string, rows: { day: string; views: number }[]) {
  const byDay = new Map(rows.map((r) => [r.day, r.views]));
  const days: { day: string; views: number }[] = [];
  for (let d = new Date(`${since}T00:00:00Z`); d <= new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    days.push({ day, views: byDay.get(day) ?? 0 });
  }
  return days;
}

/** The last `count` months up to the one `today` is in (YYYY-MM), newest first. */
export function lastMonths(today: string, count = STATS_MONTHS): string[] {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7));
}

export type MonthRow = { month: string; sent: number; approved: number; aiChecks: number; aiCostUsd: number };

/** One row per month, newest first, with 0 for months with nothing. */
export function monthRows(stats: DbStats): MonthRow[] {
  const works = new Map(stats.works_by_month.map((m) => [m.month, m]));
  const ai = new Map(stats.ai_by_month.map((m) => [m.month, m]));
  return lastMonths(stats.today).map((month) => ({
    month,
    sent: works.get(month)?.sent ?? 0,
    approved: works.get(month)?.approved ?? 0,
    aiChecks: ai.get(month)?.checks ?? 0,
    aiCostUsd: ai.get(month)?.cost_usd ?? 0,
  }));
}

/** Views in the period and their change against the period before (null when the base is too small). */
export function periodViews(stats: DbStats): { views: number; change: number | null } {
  const views = stats.views_by_day.reduce((s, d) => s + d.views, 0);
  return { views, change: changePct(views, stats.views_prev) };
}

/** What the AI cost in the month `today` is in. */
export function aiSpentThisMonth(stats: DbStats): number {
  return stats.ai_by_month.find((m) => m.month === stats.today.slice(0, 7))?.cost_usd ?? 0;
}

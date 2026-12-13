import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { MEDIUMS, THEMES, mediumLabel, themeLabel, type PublicArtwork } from "@/lib/artworks/schema";
import type { Sheet } from "./xlsx";

/**
 * The statistics page (P3.9) and its spreadsheet. The database adds up what it holds in one call (admin_stats() in
 * supabase/schema.sql); the works on show, the 37 from catalog.json included, come from the repository.
 */

/** How far back the daily views and the "most viewed" list go. */
export const STATS_DAYS = 30;
/** How many months the monthly table shows. */
export const STATS_MONTHS = 12;

const DbStatsSchema = z.object({
  today: z.iso.date(),
  since: z.iso.date(),
  works_by_status: z.record(z.string(), z.number()),
  works_by_month: z.array(z.object({ month: z.string(), sent: z.number(), approved: z.number() })),
  views_by_day: z.array(z.object({ day: z.iso.date(), views: z.number() })),
  views_by_code: z.array(z.object({ code: z.string(), recent: z.number(), total: z.number() })),
  ai_by_month: z.array(z.object({ month: z.string(), checks: z.number(), cost_usd: z.number() })),
  accounts_by_status: z.record(z.string(), z.number()),
});
export type DbStats = z.infer<typeof DbStatsSchema>;

/** The database's numbers, read as the signed-in admin; null when they cannot be read (e.g. schema.sql not run). */
export async function readDbStats(supabase: SupabaseClient | null): Promise<DbStats | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("admin_stats", { days: STATS_DAYS });
  if (error) {
    console.error("[stats] could not read statistics", error.message);
    return null;
  }
  const parsed = DbStatsSchema.safeParse(data);
  if (!parsed.success) console.error("[stats] unexpected statistics", parsed.error.message);
  return parsed.success ? parsed.data : null;
}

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
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    return d.toISOString().slice(0, 7);
  });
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

export type Count = { id: string; label: string; count: number };

/** Works on show per section and per medium, in the order the site lists them; works with no medium last. */
export function countShown(works: PublicArtwork[]): { byTheme: Count[]; byMedium: Count[] } {
  const tally = (pick: (w: PublicArtwork) => string | undefined) => {
    const counts = new Map<string, number>();
    for (const w of works) {
      const key = pick(w) ?? "";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  };
  const themes = tally((w) => w.theme);
  const mediums = tally((w) => w.medium);
  return {
    byTheme: THEMES.map((t) => ({ id: t.id, label: t.label, count: themes.get(t.id) ?? 0 })),
    byMedium: [
      ...MEDIUMS.map((m) => ({ id: m.id, label: m.label, count: mediums.get(m.id) ?? 0 })),
      { id: "", label: "Không rõ", count: mediums.get("") ?? 0 },
    ],
  };
}

export type ViewedWork = { code: string; title: string; artist: string; recent: number; total: number };

/**
 * Every work on show with its views, most viewed (in the last STATS_DAYS days) first. Views of works no longer on
 * show are left out: their titles are not public any more.
 */
export function worksWithViews(works: PublicArtwork[], views: DbStats["views_by_code"]): ViewedWork[] {
  const byCode = new Map(views.map((v) => [v.code, v]));
  return works
    .map((w) => ({
      code: w.code,
      title: w.title,
      artist: w.artistName,
      recent: byCode.get(w.code)?.recent ?? 0,
      total: byCode.get(w.code)?.total ?? 0,
    }))
    .sort((a, b) => b.recent - a.recent || b.total - a.total || a.code.localeCompare(b.code));
}

/** The spreadsheet: every work on show with its views, then the months, then the days. */
export function statsSheets(stats: DbStats | null, works: PublicArtwork[]): Sheet[] {
  const views = worksWithViews(works, stats?.views_by_code ?? []);
  const byCode = new Map(works.map((w) => [w.code, w]));
  const sheets: Sheet[] = [
    {
      name: "Tranh",
      rows: [
        ["Mã", "Tên tranh", "Người vẽ", "Khu", "Chất liệu", "Nhân vật từ"].concat(
          `Lượt xem ${STATS_DAYS} ngày`,
          "Lượt xem từ đầu",
        ),
        ...views.map((v) => {
          const w = byCode.get(v.code)!;
          const medium = w.medium ? mediumLabel(w.medium) : null;
          return [v.code, v.title, v.artist, themeLabel(w.theme), medium, w.fandom ?? null, v.recent, v.total];
        }),
      ],
    },
  ];
  if (stats) {
    sheets.push(
      {
        name: "Theo tháng",
        rows: [
          ["Tháng", "Tranh học sinh gửi", "Tranh được duyệt", "Lần AI xem tranh", "Chi phí AI (USD)"],
          ...monthRows(stats).map((m) => [m.month, m.sent, m.approved, m.aiChecks, m.aiCostUsd]),
        ],
      },
      {
        name: "Lượt xem theo ngày",
        rows: [
          ["Ngày", "Lượt xem"],
          ...everyDay(stats.since, stats.today, stats.views_by_day).map((d) => [d.day, d.views]),
        ],
      },
    );
  }
  return sheets;
}

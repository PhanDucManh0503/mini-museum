import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { MEDIUMS, THEMES, mediumLabel, themeLabel, type PublicArtwork, type ThemeId } from "@/lib/artworks/schema";
import { usd, waited } from "./format";
import {
  AI_BUDGET_USD,
  budgetTone,
  changePct,
  changeTone,
  TONE_ORDER,
  WAIT_HOURS,
  waitTone,
  type Tone,
} from "./thresholds";
import type { Sheet } from "./xlsx";

/**
 * The numbers behind the admin dashboards (P3.9): what is waiting (/admin) and how the exhibition is doing
 * (/admin/stats). The database adds up what it holds in one call (admin_stats() in supabase/schema.sql); the works on
 * show, the 37 from catalog.json included, come from the repository. Everything here is plain functions of those two,
 * so every section, card and the Excel file agree.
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

function hoursSince(from: string | null, now: string): number | null {
  return from ? (new Date(now).getTime() - new Date(from).getTime()) / 3_600_000 : null;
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

// ─── 0. what needs doing ─────────────────────────────────────────────────────────────────────────────────────

export type Alert = {
  id: string;
  tone: Tone;
  /** What is wrong, with its number. */
  title: string;
  /** How bad, against which target. */
  detail: string;
  /** Where to deal with it. */
  href: string;
  action: string;
};

/** What an admin should deal with, worst first. Empty when nothing is waiting. */
export function alerts(stats: DbStats): Alert[] {
  const list: Alert[] = [];
  const { works, accounts, profiles } = stats.waiting;

  if (works.count > 0) {
    const oldest = hoursSince(works.oldest, stats.now);
    const late = works.over_48h;
    list.push({
      id: "works",
      tone: waitTone(oldest),
      title:
        late > 0 ? `${late}/${works.count} tranh chờ duyệt quá ${WAIT_HOURS.bad} giờ` : `${works.count} tranh chờ duyệt`,
      detail: `Tranh chờ lâu nhất: ${waited(oldest ?? 0)}. Mục tiêu: trả lời trong 2 ngày.`,
      href: "/admin#queue",
      action: "Duyệt tranh",
    });
  }
  if (works.flagged > 0) {
    list.push({
      id: "flagged",
      tone: "mid",
      title: `${works.flagged} tranh AI gắn cờ cần xem kỹ`,
      detail: "Trong số tranh đang chờ duyệt; lý do ghi ở từng tranh.",
      href: "/admin#queue",
      action: "Xem tranh",
    });
  }
  if (accounts.count > 0) {
    const oldest = hoursSince(accounts.oldest, stats.now);
    list.push({
      id: "accounts",
      tone: waitTone(oldest),
      title: `${accounts.count} tài khoản chờ xác nhận`,
      detail: `Chờ lâu nhất: ${waited(oldest ?? 0)}. Chưa xác nhận thì học sinh chưa đăng tranh được.`,
      href: "/admin/accounts?xem=cho-xac-nhan",
      action: "Xác nhận",
    });
  }
  if (profiles > 0) {
    list.push({
      id: "profiles",
      tone: "mid",
      title: `${profiles} tên hoặc giới thiệu mới chờ duyệt`,
      detail: "Trong lúc chờ, trang hồ sơ vẫn hiện tên và giới thiệu cũ.",
      href: "/admin/accounts?xem=cho-duyet-ho-so",
      action: "Duyệt",
    });
  }
  const spent = aiSpentThisMonth(stats);
  if (budgetTone(spent) !== "good") {
    list.push({
      id: "ai-budget",
      tone: budgetTone(spent),
      title: `Chi phí AI tháng này ${usd(spent)}`,
      detail: `${Math.round((spent / AI_BUDGET_USD) * 100)}% ngân sách ${AI_BUDGET_USD} USD/tháng.`,
      href: "/admin/stats#overview",
      action: "Xem chi phí",
    });
  }
  return list.sort((a, b) => TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone));
}

// ─── 1. overview and 3. the review flow ──────────────────────────────────────────────────────────────────────

/** The value at quantile q (0–1) of numbers sorted ascending, interpolated; null for none. */
export function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const pos = (sorted.length - 1) * q;
  const low = Math.floor(pos);
  const high = Math.ceil(pos);
  return sorted[low] + (sorted[high] - sorted[low]) * (pos - low);
}

export type ReviewTime = {
  decided: number;
  medianHours: number | null;
  p90Hours: number | null;
  /** Share answered before the target (WAIT_HOURS.bad); null when nothing was decided. */
  onTime: number | null;
};

/** How long works waited from being sent to a decision. Median, not mean: a few forgotten works skew a mean. */
export function reviewTime(hours: number[]): ReviewTime {
  const sorted = [...hours].sort((a, b) => a - b);
  return {
    decided: sorted.length,
    medianHours: quantile(sorted, 0.5),
    p90Hours: quantile(sorted, 0.9),
    onTime: sorted.length ? sorted.filter((h) => h < WAIT_HOURS.bad).length / sorted.length : null,
  };
}

/** The review times in bands that line up with the target, for the histogram. */
export function reviewBands(hours: number[]): { label: string; count: number; tone: Tone }[] {
  const bands: { label: string; below: number; tone: Tone }[] = [
    { label: "Dưới 6 giờ", below: 6, tone: "good" },
    { label: "6–24 giờ", below: WAIT_HOURS.mid, tone: "good" },
    { label: "1–2 ngày", below: WAIT_HOURS.bad, tone: "mid" },
    { label: "2–7 ngày", below: 168, tone: "bad" },
    { label: "Từ 7 ngày", below: Infinity, tone: "bad" },
  ];
  return bands.map((b, i) => ({
    label: b.label,
    tone: b.tone,
    count: hours.filter((h) => h < b.below && (i === 0 || h >= bands[i - 1].below)).length,
  }));
}

export const DECISIONS = [
  { id: "approve", label: "Duyệt" },
  { id: "request_changes", label: "Yêu cầu sửa" },
  { id: "reject", label: "Từ chối" },
] as const;

// ─── 2. trend, per section ───────────────────────────────────────────────────────────────────────────────────

export type ThemeRow = {
  id: ThemeId;
  label: string;
  works: number;
  views: number;
  prev: number;
  change: number | null;
  tone: Tone;
  /** Views per work on show: the fair way to compare sections of different sizes. */
  perWork: number;
  daily: number[];
};

/** Each section's views in the period against the period before, with its own daily line; most viewed first. */
export function themeRows(works: PublicArtwork[], stats: DbStats): ThemeRow[] {
  const themeOf = new Map(works.map((w) => [w.code, w.theme]));
  const days = everyDay(stats.since, stats.today, []).map((d) => d.day);
  const dayIndex = new Map(days.map((d, i) => [d, i]));
  const rows = new Map(
    THEMES.map((t) => [t.id, { id: t.id, label: t.label, works: 0, views: 0, prev: 0, daily: days.map(() => 0) }]),
  );
  for (const w of works) rows.get(w.theme)!.works++;
  for (const v of stats.views_by_code) {
    const theme = themeOf.get(v.code);
    const row = theme && rows.get(theme);
    if (!row) continue;
    row.views += v.recent;
    row.prev += v.prev;
  }
  for (const v of stats.views_by_code_day) {
    const theme = themeOf.get(v.code);
    const row = theme && rows.get(theme);
    const i = dayIndex.get(v.day);
    if (row && i !== undefined) row.daily[i] += v.views;
  }
  return [...rows.values()]
    .map((r) => {
      const change = changePct(r.views, r.prev);
      return { ...r, change, tone: changeTone(change), perWork: r.works ? r.views / r.works : 0 };
    })
    .sort((a, b) => b.views - a.views);
}

// ─── 5. detail ───────────────────────────────────────────────────────────────────────────────────────────────

export type Count = { id: string; label: string; count: number };

/** Works on show per section and per medium, most first; works with no medium last. */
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
  const byCount = (a: Count, b: Count) => b.count - a.count;
  return {
    byTheme: THEMES.map((t) => ({ id: t.id, label: t.label, count: themes.get(t.id) ?? 0 })).sort(byCount),
    byMedium: [
      ...MEDIUMS.map((m) => ({ id: m.id, label: m.label, count: mediums.get(m.id) ?? 0 })).sort(byCount),
      { id: "", label: "Không rõ", count: mediums.get("") ?? 0 },
    ],
  };
}

export type ViewedWork = {
  code: string;
  title: string;
  artist: string;
  theme: ThemeId;
  recent: number;
  prev: number;
  change: number | null;
  total: number;
};

/**
 * Every work on show with its views, most viewed in the period first. Views of works no longer on show are left
 * out: their titles are not public any more.
 */
export function worksWithViews(works: PublicArtwork[], views: DbStats["views_by_code"]): ViewedWork[] {
  const byCode = new Map(views.map((v) => [v.code, v]));
  return works
    .map((w) => {
      const v = byCode.get(w.code);
      const recent = v?.recent ?? 0;
      const prev = v?.prev ?? 0;
      return {
        code: w.code,
        title: w.title,
        artist: w.artistName,
        theme: w.theme,
        recent,
        prev,
        change: changePct(recent, prev),
        total: v?.total ?? 0,
      };
    })
    .sort((a, b) => b.recent - a.recent || b.total - a.total || a.code.localeCompare(b.code));
}

// ─── the spreadsheet ─────────────────────────────────────────────────────────────────────────────────────────

/** The spreadsheet: every work on show with its views, then the months, then the days. */
export function statsSheets(stats: DbStats | null, works: PublicArtwork[]): Sheet[] {
  const views = worksWithViews(works, stats?.views_by_code ?? []);
  const byCode = new Map(works.map((w) => [w.code, w]));
  const days = stats?.days ?? 30;
  const sheets: Sheet[] = [
    {
      name: "Tranh",
      rows: [
        ["Mã", "Tên tranh", "Người vẽ", "Khu", "Chất liệu", "Nhân vật từ"].concat(
          `Lượt xem ${days} ngày`,
          `Lượt xem ${days} ngày trước đó`,
          "Lượt xem từ đầu",
        ),
        ...views.map((v) => {
          const w = byCode.get(v.code)!;
          const medium = w.medium ? mediumLabel(w.medium) : null;
          return [v.code, v.title, v.artist, themeLabel(w.theme), medium, w.fandom ?? null, v.recent, v.prev, v.total];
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

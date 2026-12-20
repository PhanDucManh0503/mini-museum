import type { Medium } from "@/lib/artworks/mediums";
import type { PublicArtwork, ThemeId } from "@/lib/artworks/schema";
import type { Section } from "@/lib/artworks/sections";
import { everyDay, type DbStats } from "./read";
import { changePct, changeTone, WAIT_HOURS, type Tone } from "./thresholds";

/** Each section of the admin home (/admin) below the alerts, as plain data the page draws: review, trends, detail. */

// ─── overview cards and the review flow ──────────────────────────────────────────────────────────────────────────────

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

// ─── trend, per section ──────────────────────────────────────────────────────────────────────────────────────────────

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

/**
 * Each section's views in the period against the period before, with its own daily line; most viewed first. Every
 * section in the list (DB.11), and any other a work is in.
 */
export function themeRows(works: PublicArtwork[], stats: DbStats, sections: readonly Section[] = []): ThemeRow[] {
  const themeOf = new Map(works.map((w) => [w.code, w.theme]));
  const days = everyDay(stats.since, stats.today, []).map((d) => d.day);
  const dayIndex = new Map(days.map((d, i) => [d, i]));
  const row = (id: ThemeId, label: string) => ({ id, label, works: 0, views: 0, prev: 0, daily: days.map(() => 0) });
  const rows = new Map(sections.map((s) => [s.id, row(s.id, s.label)]));
  for (const w of works) {
    if (!rows.has(w.theme)) rows.set(w.theme, row(w.theme, w.section.name.vi));
    rows.get(w.theme)!.works++;
  }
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

// ─── each work ───────────────────────────────────────────────────────────────────────────────────────────────────────

export type Count = { id: string; label: string; count: number };

/**
 * Works on show per section and per medium (every one in the lists, and any a work has that a list does not), most
 * first; works with no medium last.
 */
export function countShown(
  works: PublicArtwork[],
  sections: readonly Section[] = [],
  mediumList: readonly Medium[] = [],
): { byTheme: Count[]; byMedium: Count[] } {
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
  const labels = new Map(sections.map((s) => [s.id, s.label]));
  for (const w of works) if (!labels.has(w.theme)) labels.set(w.theme, w.section.name.vi);
  const mediumLabels = new Map(mediumList.map((m) => [m.id, m.label]));
  for (const w of works) {
    if (w.medium && !mediumLabels.has(w.medium)) mediumLabels.set(w.medium, w.mediumName?.vi ?? w.medium);
  }
  return {
    byTheme: [...labels].map(([id, label]) => ({ id, label, count: themes.get(id) ?? 0 })).sort(byCount),
    byMedium: [
      ...[...mediumLabels].map(([id, label]) => ({ id, label, count: mediums.get(id) ?? 0 })).sort(byCount),
      { id: "", label: "Không rõ", count: mediums.get("") ?? 0 },
    ],
  };
}

export type ViewedWork = {
  code: string;
  title: string;
  artist: string;
  theme: ThemeId;
  /** The section's name. */
  section: string;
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
        section: w.section.name.vi,
        recent,
        prev,
        change: changePct(recent, prev),
        total: v?.total ?? 0,
      };
    })
    .sort((a, b) => b.recent - a.recent || b.total - a.total || a.code.localeCompare(b.code));
}

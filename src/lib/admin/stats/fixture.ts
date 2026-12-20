import { DEFAULT_MEDIUMS, mediumText } from "@/lib/artworks/mediums";
import { SAMPLE_SECTIONS } from "@/lib/artworks/sample";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { sectionTag } from "@/lib/artworks/sections";
import type { DbStats } from "./read";

/** Shared test data for the statistics modules: three days of numbers and a few works on show. Tests only. */

/** A work on show in the sample's section `extra.theme` (anime by default), drawn with `extra.medium` if given. */
export const work = (code: string, extra: Partial<PublicArtwork> = {}) => {
  const theme = extra.theme ?? "anime";
  const section = sectionTag(SAMPLE_SECTIONS, theme);
  const mediumName = extra.medium ? mediumText(DEFAULT_MEDIUMS, extra.medium) : undefined;
  const artistName = "Minh Anh";
  return { code, title: `Tranh ${code}`, theme, artistName, section, mediumName, ...extra } as PublicArtwork;
};

export const STATS: DbStats = {
  now: "2026-12-13T07:00:00Z",
  today: "2026-12-13",
  since: "2026-12-11",
  days: 3,
  works_by_status: { pending: 2 },
  period: { sent: 4, sent_prev: 2, approved: 3, approved_prev: 1 },
  waiting: {
    works: { count: 0, oldest: null, over_24h: 0, over_48h: 0, flagged: 0 },
    accounts: { count: 0, oldest: null },
    profiles: 0,
  },
  decisions: { approve: 3 },
  review_hours: [2, 30],
  works_by_month: [{ month: "2026-11", sent: 3, approved: 1 }],
  views_by_day: [{ day: "2026-12-12", views: 5 }],
  views_prev: 2,
  views_by_code: [
    { code: "aaaaa1", recent: 2, prev: 0, total: 9 },
    { code: "aaaaa2", recent: 5, prev: 20, total: 5 },
    { code: "gone01", recent: 50, prev: 0, total: 50 },
  ],
  views_by_code_day: [
    { code: "aaaaa2", day: "2026-12-12", views: 5 },
    { code: "gone01", day: "2026-12-12", views: 50 },
  ],
  ai_by_month: [{ month: "2026-12", checks: 4, cost_usd: 0.0012 }],
  accounts_by_status: { active: 3 },
};

/** STATS with some of the "waiting" numbers changed. */
export const waiting = (over: Partial<DbStats["waiting"]["works"]>, extra: Partial<DbStats["waiting"]> = {}): DbStats => ({
  ...STATS,
  waiting: { ...STATS.waiting, works: { ...STATS.waiting.works, ...over }, ...extra },
});

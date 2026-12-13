import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { PublicArtwork } from "@/lib/artworks/schema";
import {
  alerts,
  countShown,
  everyDay,
  lastMonths,
  monthRows,
  parsePeriod,
  periodViews,
  quantile,
  reviewBands,
  reviewTime,
  statsSheets,
  themeRows,
  worksWithViews,
  type DbStats,
} from "./stats";
import { column, escape, makeXlsx } from "./xlsx";

const work = (code: string, extra: Partial<PublicArtwork> = {}) =>
  ({ code, title: `Tranh ${code}`, theme: "anime", artistName: "Minh Anh", ...extra }) as PublicArtwork;

const stats: DbStats = {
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

/** The fixture with some of the "waiting" numbers changed. */
const waiting = (over: Partial<DbStats["waiting"]["works"]>, extra: Partial<DbStats["waiting"]> = {}): DbStats => ({
  ...stats,
  waiting: { ...stats.waiting, works: { ...stats.waiting.works, ...over }, ...extra },
});

describe("statistics", () => {
  it("shows every day and every month, with 0 where nothing happened", () => {
    expect(everyDay(stats.since, stats.today, stats.views_by_day)).toEqual([
      { day: "2026-12-11", views: 0 },
      { day: "2026-12-12", views: 5 },
      { day: "2026-12-13", views: 0 },
    ]);
    expect(lastMonths("2026-01-31", 3)).toEqual(["2026-01", "2025-12", "2025-11"]);
    expect(monthRows(stats).slice(0, 2)).toEqual([
      { month: "2026-12", sent: 0, approved: 0, aiChecks: 4, aiCostUsd: 0.0012 },
      { month: "2026-11", sent: 3, approved: 1, aiChecks: 0, aiCostUsd: 0 },
    ]);
  });

  it("counts the works on show by section and medium, most first, unknown medium last", () => {
    const { byTheme, byMedium } = countShown([work("a"), work("b", { theme: "game", medium: "chi-mau" })]);
    expect(byTheme.map((t) => [t.id, t.count])).toEqual([
      ["anime", 1],
      ["game", 1],
      ["manga", 0],
      ["chan-dung", 0],
    ]);
    expect(byMedium.find((m) => m.id === "chi-mau")?.count).toBe(1);
    expect(byMedium.at(-1)).toEqual({ id: "", label: "Không rõ", count: 1 });
  });

  it("ranks works on show by recent views, leaving out works no longer shown", () => {
    const ranked = worksWithViews([work("aaaaa1"), work("aaaaa2"), work("aaaaa3")], stats.views_by_code);
    expect(ranked.map((w) => [w.code, w.recent, w.prev, w.change, w.total])).toEqual([
      ["aaaaa2", 5, 20, -75, 5],
      ["aaaaa1", 2, 0, null, 9],
      ["aaaaa3", 0, 0, null, 0],
    ]);
  });

  it("puts the works, the months and the days in the spreadsheet", () => {
    const sheets = statsSheets(stats, [work("aaaaa1", { medium: "chi-mau", fandom: "Genshin Impact" })]);
    expect(sheets.map((s) => s.name)).toEqual(["Tranh", "Theo tháng", "Lượt xem theo ngày"]);
    const [, first] = sheets[0].rows;
    expect(first).toEqual(["aaaaa1", "Tranh aaaaa1", "Minh Anh", "Anime", "Chì màu", "Genshin Impact", 2, 0, 9]);
    expect(sheets[1].rows).toHaveLength(13);
    expect(sheets[2].rows.at(-1)).toEqual(["2026-12-13", 0]);
    // Without the database's numbers, still the works on show.
    expect(statsSheets(null, [work("aaaaa1")]).map((s) => s.name)).toEqual(["Tranh"]);
  });
});

describe("dashboard", () => {
  it("reads the period from the address, 30 days unless it is one of the choices", () => {
    expect([parsePeriod("7"), parsePeriod("90"), parsePeriod("12"), parsePeriod(undefined)]).toEqual([7, 90, 30, 30]);
  });

  it("compares views only when the period before had enough of them", () => {
    expect(periodViews(stats)).toEqual({ views: 5, change: null });
    expect(periodViews({ ...stats, views_prev: 10 })).toEqual({ views: 5, change: -50 });
  });

  it("lists nothing to do when nothing waits and the AI stays in budget", () => {
    expect(alerts(stats)).toEqual([]);
  });

  it("lists what waits, worst first, coloured by how long it has waited", () => {
    const list = alerts(
      waiting(
        { count: 3, oldest: "2026-12-10T07:00:00Z", over_48h: 1, flagged: 1 },
        { accounts: { count: 1, oldest: "2026-12-13T05:00:00Z" }, profiles: 2 },
      ),
    );
    expect(list.map((a) => [a.id, a.tone])).toEqual([
      ["works", "bad"],
      ["flagged", "mid"],
      ["profiles", "mid"],
      ["accounts", "good"],
    ]);
    expect(list[0].title).toBe("1/3 tranh chờ duyệt quá 48 giờ");
    expect(list[0].detail).toContain("3 ngày");
    expect(list[3].detail).toContain("2 giờ");
  });

  it("warns about the AI budget from 80% of it", () => {
    const spent = (cost_usd: number) => alerts({ ...stats, ai_by_month: [{ month: "2026-12", checks: 1, cost_usd }] });
    expect(spent(3.9)).toEqual([]);
    expect(spent(4)[0]).toMatchObject({ id: "ai-budget", tone: "mid" });
    expect(spent(5)[0]).toMatchObject({ id: "ai-budget", tone: "bad" });
    // Last month's spending does not count against this month.
    expect(alerts({ ...stats, ai_by_month: [{ month: "2026-11", checks: 1, cost_usd: 9 }] })).toEqual([]);
  });

  it("measures review time by median and P90, and how many met the 48-hour target", () => {
    expect(quantile([], 0.5)).toBeNull();
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([0, 10], 0.9)).toBe(9);
    expect(reviewTime([50, 2, 30, 4])).toEqual({ decided: 4, medianHours: 17, p90Hours: 44, onTime: 0.75 });
    expect(reviewTime([])).toEqual({ decided: 0, medianHours: null, p90Hours: null, onTime: null });
  });

  it("puts each review time in exactly one band, the bands meeting at the targets", () => {
    const bands = reviewBands([0, 5.9, 6, 23.9, 24, 47.9, 48, 167, 168, 500]);
    expect(bands.map((b) => [b.label, b.count, b.tone])).toEqual([
      ["Dưới 6 giờ", 2, "good"],
      ["6–24 giờ", 2, "good"],
      ["1–2 ngày", 2, "mid"],
      ["2–7 ngày", 2, "bad"],
      ["Từ 7 ngày", 2, "bad"],
    ]);
  });

  it("adds up each section's views from its works on show, with a line per day", () => {
    const rows = themeRows([work("aaaaa1"), work("aaaaa2"), work("bbbbb1", { theme: "game" })], stats);
    expect(rows[0]).toMatchObject({ id: "anime", works: 2, views: 7, prev: 20, change: -65, tone: "bad", perWork: 3.5 });
    expect(rows[0].daily).toEqual([0, 5, 0]);
    // A work no longer on show counts for no section; an empty section reads 0 per work, not NaN.
    expect(rows.reduce((s, r) => s + r.views, 0)).toBe(7);
    expect(rows.find((r) => r.id === "manga")).toMatchObject({ works: 0, views: 0, perWork: 0, tone: "none" });
  });
});

describe("makeXlsx", () => {
  it("writes a workbook with a sheet per table, text kept as text", () => {
    const file = makeXlsx([
      { name: "Tranh", rows: [["Mã", "Tên"], ["abc123", "=1+1 <Furina> & “bạn”"], ["x", 3]] },
      { name: "A/B?", rows: [] },
    ]);
    const parts = unzipSync(file);
    expect(Object.keys(parts).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ]);
    expect(strFromU8(parts["xl/workbook.xml"])).toContain('name="A B "');
    const sheet = strFromU8(parts["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Mã</t></is></c>');
    expect(sheet).toContain("=1+1 &lt;Furina&gt; &amp; “bạn”");
    expect(sheet).toContain('<c r="B3"><v>3</v></c>');
    expect(sheet).not.toContain("<f>");
  });

  it("names columns past Z and drops characters XML cannot hold", () => {
    expect([column(0), column(25), column(26), column(701), column(702)]).toEqual(["A", "Z", "AA", "ZZ", "AAA"]);
    expect(escape("a\u0001b\u000bc\td")).toBe("abc\td");
  });
});

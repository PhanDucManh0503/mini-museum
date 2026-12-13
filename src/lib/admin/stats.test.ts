import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { countShown, everyDay, lastMonths, monthRows, statsSheets, worksWithViews, type DbStats } from "./stats";
import { column, escape, makeXlsx } from "./xlsx";

const work = (code: string, extra: Partial<PublicArtwork> = {}) =>
  ({ code, title: `Tranh ${code}`, theme: "anime", artistName: "Minh Anh", ...extra }) as PublicArtwork;

const stats: DbStats = {
  today: "2026-12-13",
  since: "2026-12-11",
  works_by_status: { pending: 2 },
  works_by_month: [{ month: "2026-11", sent: 3, approved: 1 }],
  views_by_day: [{ day: "2026-12-12", views: 5 }],
  views_by_code: [
    { code: "aaaaa1", recent: 2, total: 9 },
    { code: "aaaaa2", recent: 5, total: 5 },
    { code: "gone01", recent: 50, total: 50 },
  ],
  ai_by_month: [{ month: "2026-12", checks: 4, cost_usd: 0.0012 }],
  accounts_by_status: { active: 3 },
};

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

  it("counts the works on show by section and medium, unknown medium last", () => {
    const { byTheme, byMedium } = countShown([work("a"), work("b", { theme: "game", medium: "chi-mau" })]);
    expect(byTheme.map((t) => [t.id, t.count])).toEqual([
      ["anime", 1],
      ["manga", 0],
      ["game", 1],
      ["chan-dung", 0],
    ]);
    expect(byMedium.find((m) => m.id === "chi-mau")?.count).toBe(1);
    expect(byMedium.at(-1)).toEqual({ id: "", label: "Không rõ", count: 1 });
  });

  it("ranks works on show by recent views, leaving out works no longer shown", () => {
    const ranked = worksWithViews([work("aaaaa1"), work("aaaaa2"), work("aaaaa3")], stats.views_by_code);
    expect(ranked.map((w) => [w.code, w.recent, w.total])).toEqual([
      ["aaaaa2", 5, 5],
      ["aaaaa1", 2, 9],
      ["aaaaa3", 0, 0],
    ]);
  });

  it("puts the works, the months and the days in the spreadsheet", () => {
    const sheets = statsSheets(stats, [work("aaaaa1", { medium: "chi-mau", fandom: "Genshin Impact" })]);
    expect(sheets.map((s) => s.name)).toEqual(["Tranh", "Theo tháng", "Lượt xem theo ngày"]);
    const [, first] = sheets[0].rows;
    expect(first).toEqual(["aaaaa1", "Tranh aaaaa1", "Minh Anh", "Anime", "Chì màu", "Genshin Impact", 2, 9]);
    expect(sheets[1].rows).toHaveLength(13);
    expect(sheets[2].rows.at(-1)).toEqual(["2026-12-13", 0]);
    // Without the database's numbers, still the works on show.
    expect(statsSheets(null, [work("aaaaa1")]).map((s) => s.name)).toEqual(["Tranh"]);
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

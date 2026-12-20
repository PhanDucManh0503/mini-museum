import { describe, expect, it } from "vitest";
import { DEFAULT_MEDIUMS } from "@/lib/artworks/mediums";
import { SAMPLE_SECTIONS } from "@/lib/artworks/sample";
import { STATS, work } from "./fixture";
import { countShown, quantile, reviewBands, reviewTime, themeRows, worksWithViews } from "./report";

describe("statistics page sections", () => {
  it("counts the works on show by section and medium, most first, unknown medium last", () => {
    const { byTheme, byMedium } = countShown(
      [work("a"), work("b", { theme: "game", medium: "chi-mau" })],
      SAMPLE_SECTIONS,
      DEFAULT_MEDIUMS,
    );
    expect(byTheme.map((t) => [t.id, t.count])).toEqual([
      ["anime", 1],
      ["game", 1],
      ["manga", 0],
      ["chan-dung", 0],
    ]);
    expect(byMedium.find((m) => m.id === "chi-mau")?.count).toBe(1);
    expect(byMedium).toHaveLength(DEFAULT_MEDIUMS.length + 1);
    // Without the list, only the sections that have works.
    expect(countShown([work("a")]).byTheme.map((t) => t.id)).toEqual(["anime"]);
    expect(byMedium.at(-1)).toEqual({ id: "", label: "Không rõ", count: 1 });
  });

  it("ranks works on show by recent views, leaving out works no longer shown", () => {
    const ranked = worksWithViews([work("aaaaa1"), work("aaaaa2"), work("aaaaa3")], STATS.views_by_code);
    expect(ranked.map((w) => [w.code, w.recent, w.prev, w.change, w.total])).toEqual([
      ["aaaaa2", 5, 20, -75, 5],
      ["aaaaa1", 2, 0, null, 9],
      ["aaaaa3", 0, 0, null, 0],
    ]);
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
    const works = [work("aaaaa1"), work("aaaaa2"), work("bbbbb1", { theme: "game" })];
    const rows = themeRows(works, STATS, SAMPLE_SECTIONS);
    expect(rows[0]).toMatchObject({ id: "anime", works: 2, views: 7, prev: 20, change: -65, tone: "bad", perWork: 3.5 });
    expect(rows[0].daily).toEqual([0, 5, 0]);
    // A work no longer on show counts for no section; an empty section reads 0 per work, not NaN.
    expect(rows.reduce((s, r) => s + r.views, 0)).toBe(7);
    expect(rows.find((r) => r.id === "manga")).toMatchObject({ works: 0, views: 0, perWork: 0, tone: "none" });
  });

  it("names a section a work is in that the list no longer has by the work's own section", () => {
    const section = { name: { vi: "Fanart", en: "Fan art" }, letter: "F", palette: "x" };
    const stray = work("ccccc1", { theme: "fanart", section });
    const rows = themeRows([stray], STATS, SAMPLE_SECTIONS);
    expect(rows.find((r) => r.id === "fanart")).toMatchObject({ label: "Fanart", works: 1 });
    expect(countShown([stray], SAMPLE_SECTIONS).byTheme[0]).toEqual({ id: "fanart", label: "Fanart", count: 1 });
  });

  it("counts a medium the list does not have under the work's own medium name", () => {
    const stray = work("ccccc2", { medium: "mau-sap", mediumName: { vi: "Màu sáp", en: "Wax crayons" } });
    const { byMedium } = countShown([stray, work("ccccc3", { medium: "chi-mau" })], SAMPLE_SECTIONS, DEFAULT_MEDIUMS);
    expect(byMedium.slice(0, 2)).toEqual([
      { id: "chi-mau", label: "Chì màu", count: 1 },
      { id: "mau-sap", label: "Màu sáp", count: 1 },
    ]);
    // Without the list, only the mediums works have.
    expect(countShown([stray]).byMedium.map((m) => m.id)).toEqual(["mau-sap", ""]);
  });
});

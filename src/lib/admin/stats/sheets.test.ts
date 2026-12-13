import { describe, expect, it } from "vitest";
import { STATS, work } from "./fixture";
import { statsSheets } from "./sheets";

describe("statistics spreadsheet", () => {
  it("puts the works, the months and the days in the spreadsheet", () => {
    const sheets = statsSheets(STATS, [work("aaaaa1", { medium: "chi-mau", fandom: "Genshin Impact" })]);
    expect(sheets.map((s) => s.name)).toEqual(["Tranh", "Theo tháng", "Lượt xem theo ngày"]);
    const [, first] = sheets[0].rows;
    expect(first).toEqual(["aaaaa1", "Tranh aaaaa1", "Minh Anh", "Anime", "Chì màu", "Genshin Impact", 2, 0, 9]);
    expect(sheets[1].rows).toHaveLength(13);
    expect(sheets[2].rows.at(-1)).toEqual(["2026-12-13", 0]);
    // Without the database's numbers, still the works on show.
    expect(statsSheets(null, [work("aaaaa1")]).map((s) => s.name)).toEqual(["Tranh"]);
  });
});

import { describe, expect, it, test } from "vitest";
import { normalizeForSearch, searchMatcher, searchText } from "./search";

test("finds Vietnamese words typed without accents", () => {
  expect(normalizeForSearch("  Cánh Đồng ")).toBe("canh dong");
  expect(normalizeForSearch("Chân dung bút bi")).toBe("chan dung but bi");
});

const work = {
  title: "Võ sĩ",
  artistName: "Minh Anh",
  section: { name: { vi: "Danh nhân", en: "Historical figures" } },
  mediumName: { vi: "Chì than", en: "Charcoal" },
  fandom: "Genshin Impact",
  description: "Vẽ trong hai buổi",
  descriptionEn: "Drawn over two sessions",
} as Parameters<typeof searchText>[0];
const finds = (q: string) => searchMatcher(q)(searchText(work));

describe("searching works", () => {
  it("finds a work by what the page shows in either language", () => {
    for (const q of ["danh nhân", "Historical", "chì than", "charcoal", "genshin", "hai buổi", "two sessions"]) {
      expect(finds(q), q).toBe(true);
    }
    expect(finds("watercolour")).toBe(false);
  });

  it("ignores accents only when none are typed", () => {
    expect(finds("vo si")).toBe(true);
    expect(finds("võ sĩ")).toBe(true);
    expect(finds("vờ")).toBe(false);
  });

  it("does not match across two fields, and finds a work with no translation", () => {
    expect(finds("sĩ minh")).toBe(false);
    const bare = { ...work, mediumName: undefined, descriptionEn: undefined };
    expect(searchMatcher("hai buổi")(searchText(bare))).toBe(true);
    expect(searchText(bare)).not.toContain("undefined");
  });

  it("shows everything for an empty search", () => {
    expect(finds("  ")).toBe(true);
  });
});

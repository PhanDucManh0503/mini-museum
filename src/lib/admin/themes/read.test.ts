import { describe, expect, it } from "vitest";
import { newest, toSectionRows } from "./read";

describe("the newest change", () => {
  it("compares to the microsecond, as written", () => {
    expect(
      newest([
        "2026-12-19T03:21:14.236999+00:00",
        "2026-12-19T03:21:14.23+00:00",
        "2026-12-19T03:21:14.237+00:00",
        "2026-12-19T03:21:14+00:00",
      ]),
    ).toBe("2026-12-19T03:21:14.237+00:00");
    expect(newest(["2026-12-19T03:21:14.2369+00:00", "2026-12-19T03:21:14.236901+00:00"])).toBe(
      "2026-12-19T03:21:14.236901+00:00",
    );
    expect(newest(["2026-12-18T23:59:59.999999+00:00", "2026-12-19T00:00:00+00:00"])).toBe("2026-12-19T00:00:00+00:00");
    expect(newest([])).toBeNull();
  });
});

describe("the sections as the page edits them", () => {
  const row = {
    id: "anime",
    label: "Anime",
    label_en: "Anime",
    description: null,
    letter: "A",
    palette: "pastel",
    accepting: true,
    updated_at: "2026-12-19T03:21:14.236999+00:00",
  };

  it("keeps the order, gives every text, and the newest change as base", () => {
    const later = { ...row, id: "manga", letter: "M", description: "Truyện", updated_at: "2026-12-19T05:00:00+00:00" };
    expect(toSectionRows([row, later])).toEqual({
      rows: [
        { id: "anime", label: "Anime", en: "Anime", description: "", letter: "A", palette: "pastel", accepting: true,
          isNew: false },
        { id: "manga", label: "Anime", en: "Anime", description: "Truyện", letter: "M", palette: "pastel",
          accepting: true, isNew: false },
      ],
      base: "2026-12-19T05:00:00+00:00",
    });
  });

  it("gives nothing for an empty list or a row it cannot read", () => {
    expect(toSectionRows([])).toBeNull();
    expect(toSectionRows([{ ...row, accepting: "yes" }])).toBeNull();
  });
});

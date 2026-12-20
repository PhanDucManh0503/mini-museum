import { describe, expect, it } from "vitest";
import { newest, sectionWorks, toSectionExtras, toSectionRows, type WorkRow } from "./read";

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

  it("gives what each section's page edits besides, with or without DB.12's columns", () => {
    const full = { ...row, id: "manga", intro: "Giới thiệu", intro_en: null, cover_code: "abc123", cover_path: null };
    expect(toSectionExtras([row, full])).toEqual({
      anime: { intro: "", introEn: "", coverCode: null, coverPath: null, updatedAt: row.updated_at },
      manga: { intro: "Giới thiệu", introEn: "", coverCode: "abc123", coverPath: null, updatedAt: row.updated_at },
    });
    expect(toSectionExtras([{ ...row, intro: 3 }])).toEqual({});
  });
});

describe("a section's works", () => {
  const work = (over: Partial<WorkRow>): WorkRow => ({
    code: "abc123",
    title: "Tranh",
    status: "pending",
    original_path: "u/a/original.jpg",
    texture_path: null,
    artist_name: null,
    owner: { display_name: "Lan" },
    ...over,
  });

  it("lists those on show first, names the artist and the status, and marks drafts", () => {
    const rows = [
      work({ code: "aaaaaa" }),
      work({ code: "bbbbbb", status: "approved", texture_path: "t.webp", owner: null, artist_name: "Ẩn danh" }),
      work({ code: "cccccc", original_path: null }),
    ];
    const listed = sectionWorks(rows, (r) => r.texture_path);
    expect(listed.map((w) => w.code)).toEqual(["bbbbbb", "aaaaaa", "cccccc"]);
    expect(listed[0]).toEqual({
      code: "bbbbbb",
      title: "Tranh",
      artist: "Ẩn danh",
      status: "approved",
      statusLabel: "Đang triển lãm",
      draft: false,
      thumbUrl: "t.webp",
    });
    expect(listed[1]).toMatchObject({ artist: "Lan", statusLabel: "Chờ duyệt", draft: false, thumbUrl: null });
    expect(listed[2]).toMatchObject({ statusLabel: "Bản nháp, chưa gửi", draft: true });
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_MEDIUMS } from "./mediums";
import { SAMPLE_ARTWORKS, SAMPLE_SECTIONS, SAMPLE_TOUR, samplePublished, sampleStatus } from "./sample";
import type { Artwork } from "./schema";
import { toCollection } from "./sources";

function work(code: string, overrides: Partial<Artwork> = {}): Artwork {
  return {
    code,
    title: `Tranh ${code}`,
    theme: "anime",
    artistName: "Ẩn danh",
    imageUrl: `/artworks/${code}.jpg`,
    imageWidth: 800,
    imageHeight: 600,
    status: "approved",
    createdAt: "2026-12-10T00:00:00.000Z",
    ...overrides,
  };
}

describe("toCollection", () => {
  it("groups students' works by artist and lists the works with no account as imported", () => {
    const collection = toCollection({
      works: [
        { artwork: work("aaa111"), artistCode: null },
        { artwork: work("stu001"), artistCode: "k3j9x2" },
        { artwork: work("stu002"), artistCode: "k3j9x2" },
      ],
      gone: [{ code: "stu003", status: "removed" }],
    }, SAMPLE_SECTIONS, DEFAULT_MEDIUMS);
    expect(collection.works.map((w) => w.code)).toEqual(["aaa111", "stu001", "stu002"]);
    expect(collection.byArtist).toEqual({ k3j9x2: ["stu001", "stu002"] });
    expect(collection.imported).toEqual(["aaa111"]);
    expect(collection.gone).toEqual({ stu003: "removed" });
  });

  it("shows nothing from an empty database: the sample is never mixed in", () => {
    expect(toCollection({ works: [], gone: [] }, SAMPLE_SECTIONS, DEFAULT_MEDIUMS)).toEqual({
      works: [],
      gone: {},
      byArtist: {},
      imported: [],
    });
  });

  it("gives each work its section's name, room letter and colours", () => {
    const one = (artwork: Artwork) => ({ works: [{ artwork, artistCode: null }], gone: [] });
    const [shown] = toCollection(one(work("aaa111")), SAMPLE_SECTIONS, DEFAULT_MEDIUMS).works;
    expect(shown.section).toEqual({ name: { vi: "Anime", en: "Anime" }, letter: "A", palette: "pastel" });
    // A section the list no longer has: named by its id, so the work still shows.
    const [stray] = toCollection(one(work("aaa112", { theme: "fanart" })), [], []).works;
    expect(stray.section.name).toEqual({ vi: "fanart", en: "fanart" });
  });

  it("gives each work with a medium that medium's name, as the list has it", () => {
    const one = (artwork: Artwork) => ({ works: [{ artwork, artistCode: null }], gone: [] });
    const renamed = DEFAULT_MEDIUMS.map((m) => (m.id === "chi-mau" ? { ...m, label: "Chì màu gỗ" } : m));
    const [shown] = toCollection(one(work("aaa111", { medium: "chi-mau" })), SAMPLE_SECTIONS, renamed).works;
    expect(shown.mediumName).toEqual({ vi: "Chì màu gỗ", en: "Coloured pencils" });
    const [none] = toCollection(one(work("aaa112")), SAMPLE_SECTIONS, renamed).works;
    expect(none).not.toHaveProperty("mediumName");
    // A medium the list no longer has: named by its id.
    const [stray] = toCollection(one(work("aaa113", { medium: "mau-sap" })), SAMPLE_SECTIONS, []).works;
    expect(stray.mediumName).toEqual({ vi: "mau-sap", en: "mau-sap" });
  });
});

describe("the sample", () => {
  it("shows its approved works, none of them with an account", () => {
    const collection = toCollection(samplePublished(), SAMPLE_SECTIONS, DEFAULT_MEDIUMS);
    const approved = SAMPLE_ARTWORKS.filter((a) => a.status === "approved").map((a) => a.code);
    expect(collection.works.map((w) => w.code)).toEqual(approved);
    expect(collection.imported).toEqual(approved);
    expect(collection.byArtist).toEqual({});
  });

  it("answers a link's status for its own codes only", () => {
    expect(sampleStatus(SAMPLE_ARTWORKS[0].code)).toBe(SAMPLE_ARTWORKS[0].status);
    expect(sampleStatus("zzzzzz")).toBeNull();
  });

  it("lists the sections of all its works", () => {
    const ids = new Set(SAMPLE_SECTIONS.map((s) => s.id));
    for (const a of SAMPLE_ARTWORKS) expect(ids.has(a.theme), a.code).toBe(true);
  });

  it("has a tour whose stops are all sample works", () => {
    const codes = new Set(SAMPLE_ARTWORKS.map((a) => a.code));
    expect(SAMPLE_TOUR.stops.length).toBeGreaterThan(0);
    for (const stop of SAMPLE_TOUR.stops) expect(codes.has(stop.code)).toBe(true);
  });
});

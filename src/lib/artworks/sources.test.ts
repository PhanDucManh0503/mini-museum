import { describe, expect, it } from "vitest";
import { SAMPLE_ARTWORKS, SAMPLE_TOUR, samplePublished, sampleStatus } from "./sample";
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
    });
    expect(collection.works.map((w) => w.code)).toEqual(["aaa111", "stu001", "stu002"]);
    expect(collection.byArtist).toEqual({ k3j9x2: ["stu001", "stu002"] });
    expect(collection.imported).toEqual(["aaa111"]);
    expect(collection.gone).toEqual({ stu003: "removed" });
  });

  it("shows nothing from an empty database: the sample is never mixed in", () => {
    expect(toCollection({ works: [], gone: [] })).toEqual({ works: [], gone: {}, byArtist: {}, imported: [] });
  });
});

describe("the sample", () => {
  it("shows its approved works, none of them with an account", () => {
    const collection = toCollection(samplePublished());
    const approved = SAMPLE_ARTWORKS.filter((a) => a.status === "approved").map((a) => a.code);
    expect(collection.works.map((w) => w.code)).toEqual(approved);
    expect(collection.imported).toEqual(approved);
    expect(collection.byArtist).toEqual({});
  });

  it("answers a link's status for its own codes only", () => {
    expect(sampleStatus(SAMPLE_ARTWORKS[0].code)).toBe(SAMPLE_ARTWORKS[0].status);
    expect(sampleStatus("zzzzzz")).toBeNull();
  });

  it("has a tour whose stops are all sample works", () => {
    const codes = new Set(SAMPLE_ARTWORKS.map((a) => a.code));
    expect(SAMPLE_TOUR.stops.length).toBeGreaterThan(0);
    for (const stop of SAMPLE_TOUR.stops) expect(codes.has(stop.code)).toBe(true);
  });
});

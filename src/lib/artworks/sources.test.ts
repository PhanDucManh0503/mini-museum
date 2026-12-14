import { describe, expect, it } from "vitest";
import type { Published } from "./published";
import type { Artwork } from "./schema";
import { mergeSources } from "./sources";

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

const none: Published = { works: [], gone: [] };

describe("mergeSources", () => {
  it("shows the catalog alone when the database has nothing (no Supabase, or not imported yet)", () => {
    const merged = mergeSources([work("aaa111"), work("bbb222", { status: "hidden" })], none);
    expect(merged.works.map((w) => w.code)).toEqual(["aaa111"]);
    expect(merged.gone).toEqual({ bbb222: "hidden" });
  });

  it("takes an imported work from the database, as admins edited it there", () => {
    const db = work("aaa111", { title: "Tên đã sửa", imageUrl: "https://x.supabase.co/aaa111/v1/display.jpg" });
    const merged = mergeSources([work("aaa111")], { works: [{ artwork: db, artistCode: null }], gone: [] });
    expect(merged.works).toEqual([db]);
  });

  it("keeps an imported work hidden when an admin hid it, whatever the catalog says", () => {
    const merged = mergeSources([work("aaa111")], { works: [], gone: [{ code: "aaa111", status: "hidden" }] });
    expect(merged.works).toEqual([]);
    expect(merged.gone).toEqual({ aaa111: "hidden" });
  });

  it("keeps the catalog's drawing steps, which the database cannot hold yet (QV.4)", () => {
    const frames = ["/artworks/process/aaa111-1.jpg", "/artworks/aaa111.jpg"];
    const merged = mergeSources([work("aaa111", { processFrames: frames })], {
      works: [{ artwork: work("aaa111"), artistCode: null }],
      gone: [],
    });
    expect(merged.works[0].processFrames).toEqual(frames);
  });

  it("adds students' works and groups them by artist", () => {
    const merged = mergeSources([work("aaa111")], {
      works: [
        { artwork: work("stu001"), artistCode: "k3j9x2" },
        { artwork: work("stu002"), artistCode: "k3j9x2" },
      ],
      gone: [{ code: "stu003", status: "removed" }],
    });
    expect(merged.works.map((w) => w.code).sort()).toEqual(["aaa111", "stu001", "stu002"]);
    expect(merged.byArtist).toEqual({ k3j9x2: ["stu001", "stu002"] });
    expect(merged.gone).toEqual({ stu003: "removed" });
  });
});

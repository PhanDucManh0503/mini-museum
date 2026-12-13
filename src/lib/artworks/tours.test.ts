import { describe, expect, it, vi } from "vitest";
import type { Artwork } from "./schema";
import { readTourRow, resolveStops } from "./tours";

const row = {
  title: "Tour chính",
  intro: null,
  title_en: "Main tour",
  intro_en: null,
  stops: [{ code: "abc123", note: "Mở đầu" }, { code: "gone01" }, { code: "def456", note_en: "End" }],
  updated_at: "2026-12-13T05:21:14.236999+00:00",
};

describe("the saved tour", () => {
  it("reads a row of the tours table, keeping its save time exactly", () => {
    expect(readTourRow(row)).toEqual({
      tour: {
        title: "Tour chính",
        titleEn: "Main tour",
        stops: [
          { code: "abc123", note: "Mở đầu" },
          { code: "gone01" },
          { code: "def456", noteEn: "End" },
        ],
      },
      updatedAt: "2026-12-13T05:21:14.236999+00:00",
    });
  });

  it("leaves out a row that does not fit, so the site keeps the default tour", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(readTourRow({ ...row, stops: [{ code: "BAD" }] })).toBeNull();
    expect(readTourRow({ ...row, stops: [] })).toBeNull();
    expect(readTourRow(null)).toBeNull();
    expect(console.error).toHaveBeenCalledTimes(3);
  });

  it("skips stops whose work is not on show and numbers the rest without a gap", () => {
    const works = [{ code: "def456" }, { code: "abc123" }] as Artwork[];
    const stops = resolveStops(readTourRow(row)!.tour, works);
    expect(stops.map((s) => [s.step, s.artwork.code, s.note, s.noteEn])).toEqual([
      [1, "abc123", "Mở đầu", undefined],
      [2, "def456", undefined, "End"],
    ]);
  });
});

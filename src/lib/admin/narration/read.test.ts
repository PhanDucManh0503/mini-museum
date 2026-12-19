import { describe, expect, it } from "vitest";
import type { StoredNarration } from "@/lib/artworks/narrations";
import { work as statsWork } from "@/lib/admin/stats/fixture";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { narrationRows } from "./read";

const work = (code: string, title: string, extra: Partial<PublicArtwork> = {}) =>
  statsWork(code, { title, artistName: "Ẩn danh", imageUrl: `/a/${code}.webp`, ...extra });

describe("the commentary list", () => {
  it("puts works with no commentary first, then text only, then recordings, each by title", () => {
    const works = [
      work("aaaaa1", "Bích", { audioUrl: "https://x/a.mp3", textureUrl: "/t/aaaaa1.webp" }),
      work("aaaaa2", "An", { narration: "Lời" }),
      work("aaaaa3", "Ánh"),
      work("aaaaa4", "Ba"),
    ];
    const stored = new Map<string, StoredNarration>([["aaaaa1", { updatedAt: "2026-12-13T05:30:00Z" }]]);
    const rows = narrationRows(works, stored, new Set(["aaaaa2"]));
    expect(rows.map((r) => [r.code, r.has, r.custom, r.source])).toEqual([
      ["aaaaa3", "none", false, "student"],
      ["aaaaa4", "none", false, "student"],
      ["aaaaa2", "text", false, "catalog"],
      ["aaaaa1", "audio", true, "student"],
    ]);
    expect(rows[3].thumbUrl).toBe("/t/aaaaa1.webp");
    expect(rows[0].thumbUrl).toBe("/a/aaaaa3.webp");
    expect(rows[0].section).toBe("Anime");
  });
});

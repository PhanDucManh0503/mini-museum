import { describe, expect, it } from "vitest";
import type { StoredNarration } from "@/lib/artworks/narrations";
import { work as statsWork } from "@/lib/admin/stats/fixture";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { narrationEditor, narrationRows } from "./read";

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
    const stored = new Map<string, StoredNarration>([["aaaaa1", { dropsOwnAudio: false, updatedAt: "2026-12-13T05:30:00Z" }]]);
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

describe("the editor's start (P1.19)", () => {
  const listed = narrationRows([work("aaaaa1", "Bích")], new Map(), new Set())[0];
  const own = { narration: "Lời em viết", audioUrl: "https://x/voice.webm" };

  it("shows the student's own recording, never as a file an admin set", () => {
    expect(narrationEditor(listed, own, undefined)).toMatchObject({
      current: { narration: "Lời em viết", audioPath: "", audioUrl: "" },
      ownAudioUrl: "https://x/voice.webm",
      keepsOwnAudio: true,
      own: null,
    });
  });

  it("still has it after an admin changed the words, or set or dropped the recording", () => {
    const saved = { narration: "Lời sửa", dropsOwnAudio: true, updatedAt: "t" };
    expect(narrationEditor(listed, own, saved)).toMatchObject({
      current: { narration: "Lời sửa", audioPath: "" },
      ownAudioUrl: "https://x/voice.webm",
      keepsOwnAudio: false,
      base: "t",
    });
  });
});

import { describe, expect, it } from "vitest";
import { readNarrationRows, withNarration } from "./narrations";
import type { Artwork } from "./schema";

const URL = "https://example.supabase.co/";
const row = (extra: object = {}) => ({
  code: "abc123",
  narration: "Lời dẫn",
  narration_en: null,
  audio_path: "abc123/1f2e.mp3",
  updated_at: "2026-12-13T05:30:00.123456+00:00",
  ...extra,
});
const work = { code: "abc123", title: "Rem", narration: "Lời của học sinh", narrationEn: "Student's words" } as Artwork;

describe("stored commentaries", () => {
  it("reads rows by code, with the audio file's public link and the exact save time", () => {
    expect(readNarrationRows([row()], URL).get("abc123")).toEqual({
      narration: "Lời dẫn",
      narrationEn: undefined,
      audioPath: "abc123/1f2e.mp3",
      audioUrl: "https://example.supabase.co/storage/v1/object/public/narrations/abc123/1f2e.mp3",
      dropsOwnAudio: false,
      updatedAt: "2026-12-13T05:30:00.123456+00:00",
    });
  });

  it("leaves out a row that does not fit, so that work keeps its own", () => {
    const rows = readNarrationRows([row({ code: "ABC" }), row({ code: "def456", narration: 5 })], URL);
    expect(rows.size).toBe(0);
  });

  it("replaces the work's own commentary whole, an empty field meaning none", () => {
    const stored = readNarrationRows([row()], URL).get("abc123");
    expect(withNarration(work, stored)).toMatchObject({
      narration: "Lời dẫn",
      narrationEn: undefined,
      audioUrl: "https://example.supabase.co/storage/v1/object/public/narrations/abc123/1f2e.mp3",
    });
    const silent = readNarrationRows([row({ narration: null, audio_path: null })], URL).get("abc123");
    expect(withNarration(work, silent)).toMatchObject({ narration: undefined, audioUrl: undefined });
  });

  it("keeps the student's voice when an admin changed only the words, until they set another or drop it (P1.19)", () => {
    const spoken = { ...work, audioUrl: "https://x/voice.webm" } as Artwork;
    const heard = (extra: object) => withNarration(spoken, readNarrationRows([row(extra)], URL).get("abc123")).audioUrl;
    expect(heard({ audio_path: null })).toBe("https://x/voice.webm");
    expect(heard({ audio_path: null, drops_own_audio: false })).toBe("https://x/voice.webm");
    expect(heard({ audio_path: null, drops_own_audio: true })).toBeUndefined();
    expect(heard({})).toContain("/abc123/1f2e.mp3");
  });

  it("keeps the work's own when nothing is stored", () => {
    expect(withNarration(work, undefined)).toBe(work);
  });
});

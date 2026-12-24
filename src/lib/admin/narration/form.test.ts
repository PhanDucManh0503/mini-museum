import { describe, expect, it } from "vitest";
import { audioFileProblem, audioPath, isAudioPathOf, MAX_AUDIO_BYTES, readNarrationForm } from "./form";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  const all = { code: "abc123", narration: "", narrationEn: "", audioPath: "", base: "", ...fields };
  for (const [k, v] of Object.entries(all)) data.set(k, v);
  return data;
};

describe("an audio file for a commentary", () => {
  it.each([
    ["an MP3", { type: "audio/mpeg", size: 2_000_000 }, null],
    ["an M4A from an iPhone", { type: "audio/x-m4a", size: 1 }, null],
    ["a picture", { type: "image/png", size: 1000 }, "File này không phải âm thanh dùng được"],
    ["a file with no type", { type: "", size: 1000 }, "File này không phải âm thanh dùng được"],
    ["an empty file", { type: "audio/mpeg", size: 0 }, "File rỗng."],
    ["a file over 10 MB", { type: "audio/wav", size: MAX_AUDIO_BYTES + 1 }, "File lớn quá 10 MB"],
  ])("checks %s", (_, file, problem) => {
    const found = audioFileProblem(file);
    if (problem === null) expect(found).toBeNull();
    else expect(found).toContain(problem);
  });

  it("gets a new path under its work, with the extension of its type", () => {
    expect(audioPath("abc123", "audio/x-m4a", "1F2E-3A")).toBe("abc123/1f2e-3a.m4a");
    expect(isAudioPathOf("abc123", "abc123/1f2e-3a.m4a")).toBe(true);
    expect(isAudioPathOf("abc123", "def456/1f2e.mp3")).toBe(false);
    expect(isAudioPathOf("abc123", "abc123/../x.mp3")).toBe(false);
    expect(isAudioPathOf("abc123", "abc123/a.exe")).toBe(false);
  });
});

describe("the commentary form", () => {
  it("reads the texts, the file and the base, trimmed", () => {
    const read = readNarrationForm(
      form({ narration: " Lời ", audioPath: "abc123/f1.mp3", base: "2026-12-13T05:30:00.123456+00:00" }),
    );
    expect(read).toEqual({
      narration: {
        code: "abc123",
        narration: "Lời",
        narrationEn: "",
        audioPath: "abc123/f1.mp3",
        dropOwnAudio: false,
        base: "2026-12-13T05:30:00.123456+00:00",
        reset: false,
      },
    });
    expect(readNarrationForm(form({ reset: "1" }))).toMatchObject({ narration: { reset: true } });
    expect(readNarrationForm(form({ dropOwnAudio: "1" }))).toMatchObject({ narration: { dropOwnAudio: true } });
  });

  it.each([
    ["a bad code", { code: "ABC" }, "Mã tác phẩm"],
    ["another work's file", { audioPath: "def456/f1.mp3" }, "File ghi âm không đúng"],
    ["a text too long", { narration: "a".repeat(3001) }, "Lời thuyết minh dài quá 3000 ký tự."],
  ])("refuses %s", (_, fields, error) => {
    const read = readNarrationForm(form(fields));
    expect("error" in read && read.error).toContain(error);
  });
});

import { describe, expect, test } from "vitest";
import { ANONYMOUS_ARTIST, type PublicArtwork } from "@/lib/artworks/schema";
import { narrationScript } from "./narration-script";

const work = {
  code: "abc123",
  title: "Biển",
  artistName: "An",
  mediumName: { vi: "Màu nước", en: "Watercolour" },
} as PublicArtwork;
const said = (over: Partial<PublicArtwork>, lang: "vi" | "en" = "vi", play = () => {}) =>
  narrationScript({ artwork: { ...work, ...over } }, play, lang);

describe("narrationScript", () => {
  test("introduces the work with its artist and medium, in both languages", () => {
    expect(said({}).map((s) => s.text)).toEqual(["Đây là bức tranh Biển, của bạn An.", "Tranh vẽ bằng màu nước."]);
    expect(said({}, "en").map((s) => s.text)).toEqual(["This is Biển, by An.", "It is drawn in watercolour."]);
    expect(said({ artistName: ANONYMOUS_ARTIST })[0].text).toBe("Đây là bức tranh Biển.");
  });

  test("plays the student's recording instead of reading the text out", () => {
    const last = said({ audioUrl: "https://x/voice.webm", narration: "Một. Hai." }).at(-1);
    expect(last).toMatchObject({ audioUrl: "https://x/voice.webm", text: "Một. Hai." });
    expect(said({ audioUrl: "https://x/voice.webm" }).at(-1)!.text).toBe("Lời giới thiệu của bạn An.");
    // In English, a translated commentary is read; without one the recording plays, said to be in Vietnamese.
    expect(said({ audioUrl: "https://x/v.webm", narrationEn: "One." }, "en").at(-1)).toEqual({ text: "One." });
    expect(said({ audioUrl: "https://x/v.webm" }, "en").at(-1)!.text).toContain("in Vietnamese");
  });

  test("reads the commentary sentence by sentence, or else the student's words", () => {
    expect(said({ narration: "Một. Hai.", description: "Ba." }).slice(2).map((s) => s.text)).toEqual(["Một.", "Hai."]);
    expect(said({ description: "Ba. Bốn." }).slice(2).map((s) => s.text)).toEqual(["Bạn An chia sẻ: Ba.", "Bốn."]);
    // Never Vietnamese words in the English voice.
    expect(said({ description: "Ba." }, "en")).toHaveLength(2);
  });

  test("shows the drawing process while saying so", () => {
    let played = 0;
    const step = said({ processFrames: ["a", "b"] }, "vi", () => played++).find((s) => s.onStart);
    step!.onStart!();
    expect(played).toBe(1);
    expect(step!.minMs).toBeGreaterThan(0);
  });
});

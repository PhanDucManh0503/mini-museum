import { describe, expect, it } from "vitest";
import { isVoice, VOICES } from "./providers";

describe("AI voices", () => {
  it("accepts only the voices offered", () => {
    for (const v of VOICES) expect(isVoice(v.id)).toBe(true);
    expect(isVoice("Kore")).toBe(false);
    expect(isVoice(undefined)).toBe(false);
  });
});

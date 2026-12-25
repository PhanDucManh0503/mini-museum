import { describe, expect, it } from "vitest";
import { aiEnabled, geminiKey, providerFor } from "./switch";

const keys = { GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "c" };

describe("the AI switch", () => {
  it("is off by default, whatever keys the server has", () => {
    for (const env of [{}, keys, { ...keys, AI_ENABLED: "" }, { ...keys, AI_ENABLED: "0" }, { ...keys, AI_ENABLED: "false" }]) {
      expect(aiEnabled(env)).toBe(false);
      expect(geminiKey(env)).toBeUndefined();
      expect(providerFor(env)).toBeNull();
    }
  });

  it("on, takes Gemini first, then Claude, and nothing without a key", () => {
    expect(providerFor({ ...keys, AI_ENABLED: "1" })).toBe("gemini");
    expect(providerFor({ AI_ENABLED: "1", GEMINI_API_KEY: "", ANTHROPIC_API_KEY: "c" })).toBe("claude");
    expect(providerFor({ AI_ENABLED: "1" })).toBeNull();
    expect(geminiKey({ ...keys, AI_ENABLED: "1" })).toBe("g");
  });
});

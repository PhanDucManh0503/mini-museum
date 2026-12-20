import { describe, expect, it } from "vitest";
import { lookingPrompts } from "./looking";
import { DEFAULT_MEDIUMS, type Medium } from "./mediums";

describe("lookingPrompts", () => {
  const [ballpoint] = DEFAULT_MEDIUMS;

  it("adds the medium's own prompt after the general one", () => {
    const prompts = lookingPrompts({}, ballpoint);
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toEqual({ vi: ballpoint.looking, en: ballpoint.lookingEn });
  });

  it("adds none for a work without a medium, or a medium nobody wrote a prompt for", () => {
    const bare: Medium = { id: "mau-sap", label: "Màu sáp", en: "Crayons", aiHint: "wax crayons", accepting: true };
    expect(lookingPrompts({})).toHaveLength(1);
    expect(lookingPrompts({}, bare)).toHaveLength(1);
  });

  it("asks about the original character for fan art", () => {
    const prompts = lookingPrompts({ fandom: "Genshin Impact" }, ballpoint);
    expect(prompts).toHaveLength(3);
    expect(prompts[2].vi).toContain("Genshin Impact");
  });
});

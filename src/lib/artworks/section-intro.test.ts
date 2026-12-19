import { describe, expect, it } from "vitest";
import { sectionIntro } from "./section-intro";

describe("sectionIntro", () => {
  it("is null without an intro", () => {
    expect(sectionIntro({})).toBeNull();
  });

  it("gives each language its own text", () => {
    expect(sectionIntro({ intro: "Xin chào", introEn: "Hello" })).toEqual({ vi: "Xin chào", en: "Hello" });
  });

  it("shows text written in one language only in both", () => {
    expect(sectionIntro({ intro: "Xin chào" })).toEqual({ vi: "Xin chào", en: "Xin chào" });
    expect(sectionIntro({ introEn: "Hello" })).toEqual({ vi: "Hello", en: "Hello" });
  });
});

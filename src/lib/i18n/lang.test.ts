import { describe, expect, it } from "vitest";
import { LANG_SCRIPT, parseLang, pick } from "./lang";

describe("parseLang", () => {
  it("knows English and falls back to Vietnamese for anything else", () => {
    expect(parseLang("en")).toBe("en");
    expect(parseLang("vi")).toBe("vi");
    expect(parseLang(null)).toBe("vi");
    expect(parseLang("fr")).toBe("vi");
  });
});

describe("pick", () => {
  it("returns the text in the language asked for", () => {
    expect(pick("en", { vi: "Triển lãm", en: "Exhibition" })).toBe("Exhibition");
    expect(pick("vi", { vi: "Triển lãm", en: "Exhibition" })).toBe("Triển lãm");
  });
});

describe("LANG_SCRIPT", () => {
  function run(stored: string | null, throws = false) {
    const documentElement = { lang: "vi" };
    const localStorage = {
      getItem: (key: string) => {
        if (throws) throw new Error("blocked");
        return key === "lang" ? stored : null;
      },
    };
    new Function("localStorage", "document", LANG_SCRIPT)(localStorage, { documentElement });
    return documentElement.lang;
  }

  it("switches the page to English only when the visitor chose it", () => {
    expect(run("en")).toBe("en");
    expect(run("vi")).toBe("vi");
    expect(run(null)).toBe("vi");
  });

  it("keeps Vietnamese when storage is blocked", () => {
    expect(run("en", true)).toBe("vi");
  });
});

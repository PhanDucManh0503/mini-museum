import { describe, expect, it } from "vitest";
import { nameInEnglish } from "./names";

describe("nameInEnglish", () => {
  it("translates the names the layout builds", () => {
    expect(nameInEnglish("Sảnh chính")).toBe("Main hall");
    expect(nameInEnglish("Khu Game")).toBe("Games section");
    expect(nameInEnglish("Khu Chân dung")).toBe("Portraits section");
    expect(nameInEnglish("Chân dung II")).toBe("Portraits II");
    expect(nameInEnglish("C.2 · Tranh khác III")).toBe("C.2 · Other works III");
  });

  it("keeps collection names, which are titles of games and anime", () => {
    expect(nameInEnglish("G.1 · Genshin Impact")).toBe("G.1 · Genshin Impact");
    expect(nameInEnglish("Genshin Impact II")).toBe("Genshin Impact II");
  });
});

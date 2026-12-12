import { describe, expect, it } from "vitest";
import { titleIn } from "./titles";

describe("titleIn", () => {
  it("translates the pages' titles both ways", () => {
    expect(titleIn("en", "Triển lãm · Mini Museum")).toBe("Exhibition · Mini Museum");
    expect(titleIn("vi", "Exhibition · Mini Museum")).toBe("Triển lãm · Mini Museum");
    expect(titleIn("en", "Mini Museum · Phòng tranh trực tuyến của học sinh")).toBe(
      "Mini Museum · An online gallery of students' art",
    );
  });

  it("keeps works' titles and changes nothing the second time", () => {
    expect(titleIn("en", "Go Beyond · Mini Museum")).toBe("Go Beyond · Mini Museum");
    expect(titleIn("en", titleIn("en", "Phòng tranh 3D · Mini Museum"))).toBe("3D gallery · Mini Museum");
  });
});

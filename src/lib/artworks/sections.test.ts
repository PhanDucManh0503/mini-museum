import { describe, expect, it } from "vitest";
import {
  acceptingSections,
  mayChooseSection,
  SectionIdSchema,
  sectionLabel,
  sectionOf,
  sectionTag,
  sectionText,
  type Section,
} from "./sections";

const SECTIONS: Section[] = [
  { id: "anime", label: "Anime", en: "Anime", letter: "A", palette: "pastel", accepting: true },
  { id: "chan-dung", label: "Chân dung", en: "Portraits", letter: "C", palette: "co-dien", accepting: false },
];

describe("section ids", () => {
  it("takes lower-case words joined by hyphens, never the 3D hall's id", () => {
    for (const id of ["anime", "chan-dung", "original-character", "k3"]) {
      expect(SectionIdSchema.safeParse(id).success, id).toBe(true);
    }
    for (const id of ["Anime", "chân-dung", "a", "-anime", "anime-", "a b", "lobby", "x".repeat(31)]) {
      expect(SectionIdSchema.safeParse(id).success, id).toBe(false);
    }
  });
});

describe("finding a section", () => {
  it("gives its names and what a work carries of it", () => {
    expect(sectionText(SECTIONS, "chan-dung")).toEqual({ vi: "Chân dung", en: "Portraits" });
    expect(sectionLabel(SECTIONS, "anime")).toBe("Anime");
    expect(sectionTag(SECTIONS, "chan-dung")).toEqual({
      name: { vi: "Chân dung", en: "Portraits" },
      letter: "C",
      palette: "co-dien",
    });
  });

  it("stands in for one the list does not have, named by its id, closed", () => {
    expect(sectionOf(SECTIONS, "fanart")).toMatchObject({
      id: "fanart",
      label: "fanart",
      letter: "F",
      accepting: false,
    });
  });
});

describe("choosing a section", () => {
  it("offers only open sections for a new work", () => {
    expect(acceptingSections(SECTIONS).map((s) => s.id)).toEqual(["anime"]);
    expect(mayChooseSection(SECTIONS, "anime")).toBe(true);
    expect(mayChooseSection(SECTIONS, "chan-dung")).toBe(false);
    expect(mayChooseSection(SECTIONS, "fanart")).toBe(false);
  });

  it("lets a work stay in its own section after it closes, and admins use any section there is", () => {
    expect(mayChooseSection(SECTIONS, "chan-dung", { current: "chan-dung" })).toBe(true);
    expect(mayChooseSection(SECTIONS, "chan-dung", { current: "anime" })).toBe(false);
    expect(mayChooseSection(SECTIONS, "chan-dung", { admin: true })).toBe(true);
    expect(mayChooseSection(SECTIONS, "fanart", { admin: true, current: "fanart" })).toBe(false);
  });
});

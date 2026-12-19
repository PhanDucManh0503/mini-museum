import { describe, expect, it } from "vitest";
import type { PublicArtwork } from "./schema";
import { sectionCover, sectionPictureUrl } from "./section-cover";

const work = (code: string) => ({ code }) as PublicArtwork;
const works = [work("aaa111"), work("bbb222")];
const url = "https://x.supabase.co/";

describe("sectionCover", () => {
  it("is the work admins picked, while it is on show", () => {
    expect(sectionCover({ coverCode: "bbb222" }, works, url)).toEqual({ kind: "work", artwork: works[1] });
  });

  it("is the uploaded picture, by its public link", () => {
    expect(sectionCover({ coverPath: "game/anh.webp" }, works, url)).toEqual({
      kind: "picture",
      url: "https://x.supabase.co/storage/v1/object/public/sections/game/anh.webp",
    });
  });

  it("is the first work otherwise: none picked, the picked one hidden since, or no project for the picture", () => {
    for (const section of [{}, { coverCode: "zzz999" }]) {
      expect(sectionCover(section, works, url)).toEqual({ kind: "work", artwork: works[0] });
    }
    expect(sectionCover({ coverPath: "game/anh.webp" }, works)).toEqual({ kind: "work", artwork: works[0] });
  });

  it("is nothing for a section without works or picture", () => {
    expect(sectionCover({}, [], url)).toBeNull();
  });
});

describe("sectionPictureUrl", () => {
  it("joins the project's link and the path", () => {
    expect(sectionPictureUrl("https://x.supabase.co", "a/b.webp")).toBe(
      "https://x.supabase.co/storage/v1/object/public/sections/a/b.webp",
    );
  });
});

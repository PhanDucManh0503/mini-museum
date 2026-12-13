import { describe, expect, it } from "vitest";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { toForm, toTourWork } from "./read";

describe("the tour editor's data", () => {
  it("gives every text of the tour a value, empty for none", () => {
    expect(toForm({ title: "Tour", stops: [{ code: "abc123", note: "Mở đầu" }] })).toEqual({
      title: "Tour",
      intro: "",
      titleEn: "",
      introEn: "",
      stops: [{ code: "abc123", note: "Mở đầu", noteEn: "" }],
    });
  });

  it("shows each work with its small 3D picture and where it came from", () => {
    const work = {
      code: "abc123",
      title: "Furina",
      artistName: "Bảo",
      theme: "game",
      imageUrl: "/artworks/abc123.webp",
      textureUrl: "/artworks/tex/abc123.webp",
    } as PublicArtwork;
    expect(toTourWork(work, new Set(["abc123"]))).toEqual({
      code: "abc123",
      title: "Furina",
      artist: "Bảo",
      theme: "game",
      thumbUrl: "/artworks/tex/abc123.webp",
      source: "catalog",
    });
    expect(toTourWork({ ...work, textureUrl: undefined }, new Set())).toMatchObject({
      thumbUrl: "/artworks/abc123.webp",
      source: "student",
    });
  });
});

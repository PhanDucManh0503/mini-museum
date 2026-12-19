import { describe, expect, it } from "vitest";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { SAMPLE_TOUR } from "@/lib/artworks/sample";
import { toForm, toTourWork, unsavedTour } from "./read";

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

  it("starts an unsaved tour from the one visitors see, keeping only the stops on show", () => {
    const [first, second] = SAMPLE_TOUR.stops.map((s) => s.code);
    const form = unsavedTour(new Set([second, "zzz999"]));
    expect(form.title).toBe(SAMPLE_TOUR.title);
    expect(form.stops.map((s) => s.code)).toEqual([second]);
    expect(form.stops.map((s) => s.code)).not.toContain(first);
    expect(unsavedTour(new Set()).stops).toEqual([]);
  });

  it("shows each work with its small 3D picture and where it came from", () => {
    const work = {
      code: "abc123",
      title: "Furina",
      artistName: "Bảo",
      theme: "game",
      section: { name: { vi: "Game", en: "Games" }, letter: "G", palette: "game-toi" },
      imageUrl: "/artworks/abc123.webp",
      textureUrl: "/artworks/tex/abc123.webp",
    } as PublicArtwork;
    expect(toTourWork(work, new Set(["abc123"]))).toEqual({
      code: "abc123",
      title: "Furina",
      artist: "Bảo",
      section: "Game",
      thumbUrl: "/artworks/tex/abc123.webp",
      source: "catalog",
    });
    expect(toTourWork({ ...work, textureUrl: undefined }, new Set())).toMatchObject({
      thumbUrl: "/artworks/abc123.webp",
      source: "student",
    });
  });
});

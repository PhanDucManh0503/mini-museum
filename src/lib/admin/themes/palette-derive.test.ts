import { describe, expect, it } from "vitest";
import { BUILTIN_PALETTES, COLOUR_KEYS, RoomPaletteSchema, contrast } from "@/lib/artworks/palettes";
import { BANNER_MIN_CONTRAST, BANNER_TEXT_CONTRAST, bannerReads, derivePalette, isDark, mix } from "./palette-derive";

const luminance = (hex: string) => contrast(hex, "#000000");

describe("mixing colours", () => {
  it("goes from one to the other", () => {
    expect(mix("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mix("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#ff0000", "#0000ff", 0.25)).toBe("#bf0040");
  });

  it("tells dark colours from light ones", () => {
    expect(isDark("#1c1c1c")).toBe(true);
    expect(isDark("#efefec")).toBe(false);
    expect(isDark("#ffff00")).toBe(false);
  });
});

describe("a palette from three colours", () => {
  const bases = [
    ...BUILTIN_PALETTES.map((p) => p.colours),
    { wall: "#ffffff", accent: "#ffffff", floor: "#ffffff" },
    { wall: "#000000", accent: "#000000", floor: "#000000" },
    { wall: "#777777", accent: "#777777", floor: "#777777" },
    { wall: "#F0E0D0", accent: "#FFD700", floor: "#8B4513" },
    { wall: "#202040", accent: "#00ff00", floor: "#303030" },
    { wall: "#fafafa", accent: "#3366ff", floor: "#c0a080" },
  ];

  it("keeps the three colours and gives all eleven as lower-case #rrggbb", () => {
    for (const base of bases) {
      const palette = derivePalette(base);
      expect(RoomPaletteSchema.safeParse(palette).success).toBe(true);
      expect(Object.keys(palette).sort()).toEqual([...COLOUR_KEYS].sort());
      expect([palette.wall, palette.accent, palette.floor]).toEqual(
        [base.wall, base.accent, base.floor].map((c) => c.toLowerCase()),
      );
    }
  });

  it("always gives lettering that reads on the accent wall", () => {
    for (const base of bases) {
      const palette = derivePalette(base);
      expect(contrast(palette.bannerText, palette.accent)).toBeGreaterThanOrEqual(BANNER_TEXT_CONTRAST);
      expect(contrast(palette.bannerSub, palette.accent)).toBeGreaterThanOrEqual(BANNER_MIN_CONTRAST);
      expect(bannerReads(palette)).toBe(true);
    }
    // Every grey from black to white.
    for (let v = 0; v <= 255; v += 5) {
      const grey = mix("#000000", "#ffffff", v / 255);
      expect(bannerReads(derivePalette({ wall: grey, accent: grey, floor: grey }))).toBe(true);
    }
  });

  it("draws lines on the floor and a dark background, and follows the wall for the ceiling", () => {
    const light = derivePalette({ wall: "#ece3d3", accent: "#6e2b2b", floor: "#c79a72" });
    expect(luminance(light.floorLine)).toBeLessThan(luminance(light.floor));
    expect(luminance(light.ceiling)).toBeGreaterThan(luminance(light.wall));
    expect(isDark(light.background)).toBe(true);
    const dark = derivePalette({ wall: "#262b45", accent: "#6a4cff", floor: "#2f2b3a" });
    expect(luminance(dark.floorLine)).toBeGreaterThan(luminance(dark.floor));
    expect(luminance(dark.ceiling)).toBeLessThan(luminance(dark.wall));
  });

  it("is the same every time", () => {
    const base = { wall: "#e3edf5", accent: "#1f5f8b", floor: "#c9b79c" };
    expect(derivePalette(base)).toEqual(derivePalette({ ...base }));
  });
});

describe("whether the lettering reads", () => {
  it("needs both lines at 3 or more", () => {
    expect(bannerReads({ accent: "#6e2b2b", bannerText: "#fbefe0", bannerSub: "#e8c9c0" })).toBe(true);
    expect(bannerReads({ accent: "#6e2b2b", bannerText: "#fbefe0", bannerSub: "#7a3a3a" })).toBe(false);
    expect(bannerReads({ accent: "#ffffff", bannerText: "#eeeeee", bannerSub: "#000000" })).toBe(false);
  });
});

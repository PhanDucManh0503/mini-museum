import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BUILTIN_PALETTES,
  COLOUR_KEYS,
  DEFAULT_PALETTE,
  LOBBY_PALETTE,
  contrast,
  paletteColours,
  type Palette,
} from "./palettes";

/** The built-in palettes as supabase/schema.sql copies them into `palettes`. */
function schemaPalettes(): Palette[] {
  const sql = readFileSync("supabase/schema.sql", "utf8");
  const start = sql.indexOf("insert into public.palettes as p");
  const values = sql.slice(start, sql.indexOf(") as v (", start));
  const rows = [...values.matchAll(/\('([a-z0-9-]+)', '([^']+)', (\d+),([^)]*)\)/g)];
  return rows.map(([, id, label, , colours]) => {
    const hex = colours.match(/#[0-9a-f]{6}/g) ?? [];
    return { id, label, builtin: true, colours: Object.fromEntries(COLOUR_KEYS.map((k, i) => [k, hex[i]])) } as Palette;
  });
}

describe("built-in palettes", () => {
  it("are the ones supabase/schema.sql copies into the database, in the same order", () => {
    expect(schemaPalettes()).toEqual(BUILTIN_PALETTES);
  });

  it("have distinct ids, the default among them", () => {
    const ids = BUILTIN_PALETTES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(DEFAULT_PALETTE);
  });

  it("paint the section's name readably on the accent wall (contrast at least 3, large text)", () => {
    for (const { id, colours } of [...BUILTIN_PALETTES, { id: "lobby", colours: LOBBY_PALETTE }]) {
      expect(contrast(colours.bannerText, colours.accent), id).toBeGreaterThanOrEqual(3);
      expect(contrast(colours.bannerSub, colours.accent), id).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("paletteColours", () => {
  const own: Palette = { ...BUILTIN_PALETTES[0], id: "rieng", builtin: false };

  it("finds a palette in the list read, else a built-in one, else the default", () => {
    expect(paletteColours([own], "rieng")).toBe(own.colours);
    expect(paletteColours([], "bien")).toEqual(BUILTIN_PALETTES.find((p) => p.id === "bien")!.colours);
    expect(paletteColours([own], "khong-co")).toEqual(BUILTIN_PALETTES.find((p) => p.id === DEFAULT_PALETTE)!.colours);
  });
});

describe("contrast", () => {
  it("is 21 for black on white and 1 for a colour on itself", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrast("#6e2b2b", "#6e2b2b")).toBe(1);
  });
});

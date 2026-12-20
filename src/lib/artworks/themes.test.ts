import { describe, expect, it, vi } from "vitest";
import { BUILTIN_PALETTES } from "./palettes";
import { beforeDb12, readPaletteRows, readThemeRows } from "./themes";

const row = (extra: Record<string, unknown> = {}) => ({
  id: "game",
  label: "Game",
  label_en: "Games",
  description: null,
  letter: "G",
  palette: "game-toi",
  accepting: true,
  ...extra,
});

describe("readThemeRows", () => {
  it("reads the rows as sections, in their order", () => {
    const anime = row({ id: "anime", label: "Anime", label_en: "Anime", letter: "A", description: "Mô tả" });
    const [game, second] = readThemeRows([row(), anime]);
    expect(game).toEqual({ id: "game", label: "Game", en: "Games", letter: "G", palette: "game-toi", accepting: true });
    expect(second).toMatchObject({ id: "anime", en: "Anime", description: "Mô tả", letter: "A" });
  });

  it("leaves out a row that does not fit, and logs it", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(readThemeRows([row({ id: "Bad Id" }), row({ letter: "gg" }), { id: "x" }, null, row()])).toHaveLength(1);
    expect(console.error).toHaveBeenCalled();
  });
});

describe("readThemeRows, DB.12", () => {
  it("reads a section's introduction and picture, and leaves them out when not set", () => {
    const [game] = readThemeRows([row({ intro: "Thế giới game.", intro_en: "Game worlds.", cover_code: "abc123" })]);
    expect(game).toMatchObject({ intro: "Thế giới game.", introEn: "Game worlds.", coverCode: "abc123" });
    expect(game.coverPath).toBeUndefined();
    const [plain] = readThemeRows([row({ intro: null, cover_path: null })]);
    expect([plain.intro, plain.coverPath]).toEqual([undefined, undefined]);
  });
});

describe("readPaletteRows", () => {
  const paletteRow = (extra: Record<string, unknown> = {}) => {
    const { id, label, colours: c } = BUILTIN_PALETTES[0];
    return {
      id,
      label,
      builtin: true,
      wall: c.wall,
      accent: c.accent,
      floor: c.floor,
      floor_line: c.floorLine,
      ceiling: c.ceiling,
      skirting: c.skirting,
      light: c.light,
      laylight: c.laylight,
      background: c.background,
      banner_text: c.bannerText,
      banner_sub: c.bannerSub,
      ...extra,
    };
  };

  it("reads the rows as palettes", () => {
    expect(readPaletteRows([paletteRow()])).toEqual([BUILTIN_PALETTES[0]]);
  });

  it("leaves out a row that does not fit, and logs it", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rows = [paletteRow({ wall: "red" }), paletteRow({ id: "lobby" }), null, paletteRow()];
    expect(readPaletteRows(rows)).toHaveLength(1);
    expect(console.error).toHaveBeenCalled();
  });
});

describe("beforeDb12", () => {
  it("is a missing column or table, nothing else", () => {
    for (const code of ["42703", "42P01", "PGRST204", "PGRST205"]) expect(beforeDb12({ code })).toBe(true);
    for (const error of [null, { code: "42501" }, { code: "PGRST301" }, {}]) expect(beforeDb12(error)).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import { readThemeRows } from "./themes";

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

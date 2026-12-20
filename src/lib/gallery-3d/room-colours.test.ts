import { describe, expect, it } from "vitest";
import { BUILTIN_PALETTES, DEFAULT_PALETTE, LOBBY_PALETTE, type Palette } from "@/lib/artworks/palettes";
import { roomColours } from "./room-colours";

const builtin = (id: string) => BUILTIN_PALETTES.find((p) => p.id === id)!.colours;
const colours = { ...LOBBY_PALETTE, wall: "#102030" };
const own: Palette = { id: "bien-dem", label: "Biển đêm", builtin: false, colours };

describe("roomColours", () => {
  it("gives the hall its own colours, whatever the list holds", () => {
    expect(roomColours([own], "lobby")).toEqual(LOBBY_PALETTE);
  });

  it("finds a palette admins made", () => {
    expect(roomColours([own], "bien-dem").wall).toBe("#102030");
  });

  it("falls back to a built-in one, then to the default", () => {
    expect(roomColours([], "pastel")).toEqual(builtin("pastel"));
    expect(roomColours([own], "da-xoa")).toEqual(builtin(DEFAULT_PALETTE));
  });
});

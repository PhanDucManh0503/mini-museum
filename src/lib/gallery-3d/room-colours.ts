import { LOBBY_PALETTE, paletteColours, type Palette, type RoomPalette } from "@/lib/artworks/palettes";

/**
 * A 3D room's colours by the palette id its layout names (./layout.ts): the hall's for "lobby", else the section's
 * from the palettes read (repository.listPalettes(), admins' own included), else a built-in one, else the default.
 */
export function roomColours(palettes: readonly Palette[], id: string): RoomPalette {
  return id === "lobby" ? LOBBY_PALETTE : paletteColours(palettes, id);
}

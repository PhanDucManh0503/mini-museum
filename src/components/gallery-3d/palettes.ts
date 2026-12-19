/**
 * The 3D gallery's colours that are the same in every room. Each room's own colours are its section's palette
 * (src/lib/artworks/palettes.ts and the `palettes` table, DB.12), found with roomColours() (src/lib/gallery-3d).
 */
export type { RoomPalette } from "@/lib/artworks/palettes";

/** Picture frames and wall labels look the same in every room. */
export const COLORS = {
  frame: "#2a2d36",
  plaque: "#ffffff",
};

/**
 * The 3D gallery's colours: one palette per room (a section's rooms share it), and the frames and labels. A section
 * names its palette (`themes.palette`, DB.11), so admins pick one of these for a new section; a name that is not here
 * gets DEFAULT_PALETTE.
 */

/** Picture frames and wall labels look the same in every room. */
export const COLORS = {
  frame: "#2a2d36",
  plaque: "#ffffff",
};

/** Each room has its own look, so stepping through a door feels like entering another space. */
export type RoomPalette = {
  wall: string;
  /** End wall and door frames. */
  accent: string;
  floor: string;
  floorLine: string;
  ceiling: string;
  skirting: string;
  /** Colour of the ceiling lamps. */
  light: string;
  /** Skylight panels in the ceiling. */
  laylight: string;
  /** Background and fog, seen only far away. */
  background: string;
  bannerText: string;
  bannerSub: string;
};

export const PALETTES: Record<string, RoomPalette> = {
  lobby: {
    wall: "#f3f4f3",
    accent: "#2747b8",
    floor: "#cbbda6",
    floorLine: "#b4a58c",
    ceiling: "#fafafa",
    skirting: "#d7d9dc",
    light: "#ffe2bd",
    laylight: "#fbf8f2",
    background: "#20232b",
    bannerText: "#ffffff",
    bannerSub: "#e0e6fa",
  },
  // A classic museum room, deep burgundy and dark wood (portraits).
  "co-dien": {
    wall: "#ece3d3",
    accent: "#6e2b2b",
    floor: "#7a5236",
    floorLine: "#5f3f29",
    ceiling: "#f6f1e8",
    skirting: "#cbbfa9",
    light: "#ffd7a0",
    laylight: "#fff1d8",
    background: "#2a201a",
    bannerText: "#fbefe0",
    bannerSub: "#e8c9c0",
  },
  // Soft pastel pink, light wood (anime).
  pastel: {
    wall: "#f6e9f0",
    accent: "#c4507c",
    floor: "#c79a72",
    floorLine: "#ad8058",
    ceiling: "#fdf7fa",
    skirting: "#e6d2dc",
    light: "#ffe0ec",
    laylight: "#fff2f7",
    background: "#2d2229",
    bannerText: "#fff4f8",
    bannerSub: "#ffd3e3",
  },
  // A dark room with violet light, so the spotlit paintings glow like screens (games).
  "game-toi": {
    wall: "#262b45",
    accent: "#6a4cff",
    floor: "#2f2b3a",
    floorLine: "#45405a",
    ceiling: "#1f2338",
    skirting: "#3a4064",
    light: "#b9a8ff",
    laylight: "#5b4fb0",
    background: "#14162a",
    bannerText: "#f1edff",
    bannerSub: "#c9bfff",
  },
  // Black and white, like the page of a comic (manga).
  "trang-den": {
    wall: "#efefec",
    accent: "#1c1c1c",
    floor: "#9a9792",
    floorLine: "#7f7c77",
    ceiling: "#fafaf8",
    skirting: "#d3d3cf",
    light: "#fff6e6",
    laylight: "#ffffff",
    background: "#202020",
    bannerText: "#ffffff",
    bannerSub: "#cfcfcf",
  },
};

/** The palettes a section may take, as /admin/themes names them (all but the hall's). */
export const SECTION_PALETTES: { name: string; label: string }[] = [
  { name: "co-dien", label: "Cổ điển (đỏ rượu, gỗ tối)" },
  { name: "pastel", label: "Pastel (hồng nhạt, gỗ sáng)" },
  { name: "game-toi", label: "Phòng tối (ánh tím)" },
  { name: "trang-den", label: "Trắng đen (như trang truyện)" },
];

/** For a section whose palette name is not above. */
export const DEFAULT_PALETTE = "co-dien";

/**
 * A room's colours by palette name: its section's (sub-rooms share them, so a wing reads as one place), or "lobby"
 * for the hall's.
 */
export function paletteOf(name: string): RoomPalette {
  return Object.hasOwn(PALETTES, name) ? PALETTES[name] : PALETTES[DEFAULT_PALETTE];
}

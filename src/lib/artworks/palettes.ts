/**
 * The 3D rooms' colour sets (DB.12). The built-in ones are defined here, and supabase/schema.sql copies them into the
 * `palettes` table (palettes.test.ts keeps the two equal); admins add their own there. A section names one by id
 * (`themes.palette`); the hall has its own (LOBBY_PALETTE). Read the list through repository.listPalettes().
 *
 * Pure and imported with relative paths, like ./sections.ts.
 */
import { z } from "zod";

const Hex = z.string().regex(/^#[0-9a-f]{6}$/, "Màu viết dạng #rrggbb (chữ thường).");

/** Each room has its own look, so stepping through a door feels like entering another space. */
export const RoomPaletteSchema = z.object({
  wall: Hex,
  /** End wall (where the section's name is painted) and door frames. */
  accent: Hex,
  floor: Hex,
  floorLine: Hex,
  ceiling: Hex,
  skirting: Hex,
  /** Colour of the ceiling lamps. */
  light: Hex,
  /** Skylight panels in the ceiling. */
  laylight: Hex,
  /** Background and fog, seen only far away. */
  background: Hex,
  /** The lettering painted on the accent wall. */
  bannerText: Hex,
  bannerSub: Hex,
});
export type RoomPalette = z.infer<typeof RoomPaletteSchema>;

/** The colours, in the order of the `palettes` table's columns. */
export const COLOUR_KEYS = [
  "wall",
  "accent",
  "floor",
  "floorLine",
  "ceiling",
  "skirting",
  "light",
  "laylight",
  "background",
  "bannerText",
  "bannerSub",
] as const satisfies readonly (keyof RoomPalette)[];

/** A palette's id: like a section's, lower-case words joined by hyphens; "lobby" is the hall's. */
export const PaletteIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .min(2)
  .max(30)
  .refine((id) => id !== "lobby");

export const PaletteSchema = z.object({
  id: PaletteIdSchema,
  label: z.string().trim().min(1).max(40),
  /** Defined in the code (below), the same for every project; admins cannot change or delete it. */
  builtin: z.boolean(),
  colours: RoomPaletteSchema,
});
export type Palette = z.infer<typeof PaletteSchema>;

/** The hall's colours: not a section's, so never in the list. */
export const LOBBY_PALETTE: RoomPalette = {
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
};

const builtin = (id: string, label: string, colours: RoomPalette): Palette => ({ id, label, builtin: true, colours });

/** In the order admins see them. Changing one here changes it on the project too (schema.sql runs again). */
export const BUILTIN_PALETTES: Palette[] = [
  // A classic museum room, deep burgundy and dark wood.
  builtin("co-dien", "Cổ điển (đỏ rượu, gỗ tối)", {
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
  }),
  // Soft pastel pink, light wood.
  builtin("pastel", "Pastel (hồng nhạt, gỗ sáng)", {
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
  }),
  // A dark room with violet light, so the spotlit paintings glow like screens.
  builtin("game-toi", "Phòng tối (ánh tím)", {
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
  }),
  // Black and white, like the page of a comic.
  builtin("trang-den", "Trắng đen (như trang truyện)", {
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
  }),
  // Pale leaf green and oak, like a glasshouse.
  builtin("vuon-xanh", "Vườn xanh (xanh lá, gỗ sồi)", {
    wall: "#e6efe2",
    accent: "#2f6b3f",
    floor: "#a27b55",
    floorLine: "#86633f",
    ceiling: "#f5f9f3",
    skirting: "#c5d3bf",
    light: "#fff0c8",
    laylight: "#f6fbef",
    background: "#1c261e",
    bannerText: "#f2fbf3",
    bannerSub: "#cfe6d4",
  }),
  // Sea blue and bleached wood.
  builtin("bien", "Biển (xanh dương, gỗ trắng)", {
    wall: "#e3edf5",
    accent: "#1f5f8b",
    floor: "#c9b79c",
    floorLine: "#ae9b7f",
    ceiling: "#f6f9fc",
    skirting: "#c3d3e0",
    light: "#eaf4ff",
    laylight: "#f5faff",
    background: "#16222d",
    bannerText: "#f1f8ff",
    bannerSub: "#cde2f3",
  }),
  // Peach walls and red wood, warm light.
  builtin("hoang-hon", "Hoàng hôn (cam đào, gỗ đỏ)", {
    wall: "#f6e4d6",
    accent: "#a8441c",
    floor: "#8a4f32",
    floorLine: "#6f3d26",
    ceiling: "#fcf4ee",
    skirting: "#e3c7b2",
    light: "#ffc98f",
    laylight: "#fff0e1",
    background: "#2b1b14",
    bannerText: "#fff3ea",
    bannerSub: "#ffd9c4",
  }),
  // Terracotta and a brick floor.
  builtin("gach-nung", "Gạch nung (đất nung, sàn gạch)", {
    wall: "#ead8c8",
    accent: "#8c3b22",
    floor: "#a5563a",
    floorLine: "#86432c",
    ceiling: "#f7eee6",
    skirting: "#d2b9a4",
    light: "#ffd9a8",
    laylight: "#fbefe3",
    background: "#2a1a14",
    bannerText: "#fff1e8",
    bannerSub: "#f0c9b6",
  }),
  // Jade green and pale stone.
  builtin("ngoc-bich", "Ngọc bích (xanh ngọc, đá sáng)", {
    wall: "#dcefeb",
    accent: "#0f6b5d",
    floor: "#b8b2a6",
    floorLine: "#9c9689",
    ceiling: "#f2faf8",
    skirting: "#bcd9d3",
    light: "#e6fff6",
    laylight: "#f3fffb",
    background: "#132623",
    bannerText: "#effffb",
    bannerSub: "#c4ebe3",
  }),
  // A night-blue room with golden lettering.
  builtin("dem-sao", "Đêm sao (xanh đêm, ánh vàng)", {
    wall: "#1f2a44",
    accent: "#d9a730",
    floor: "#2b2f3a",
    floorLine: "#3d4250",
    ceiling: "#18213a",
    skirting: "#34405e",
    light: "#ffd98a",
    laylight: "#3a4a78",
    background: "#0f1424",
    bannerText: "#141a2e",
    bannerSub: "#3b3418",
  }),
];

/** For a section whose palette is not in the list (a project where a read failed). */
export const DEFAULT_PALETTE = "co-dien";

/** A room's colours by palette id, from `palettes` (the list read), else the built-in ones, else the default. */
export function paletteColours(palettes: readonly Palette[], id: string): RoomPalette {
  const found = palettes.find((p) => p.id === id) ?? BUILTIN_PALETTES.find((p) => p.id === id);
  return (found ?? BUILTIN_PALETTES.find((p) => p.id === DEFAULT_PALETTE)!).colours;
}

/** WCAG contrast of two colours (1 to 21): the lettering on the accent wall must be at least 3 (large text). */
export function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

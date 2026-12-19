import { contrast, type RoomPalette } from "@/lib/artworks/palettes";

/**
 * A whole room palette from three colours an admin picks (DB.12): the wall, the accent (end wall and door frames) and
 * the floor. The other eight follow from them, close to how the built-in palettes are made: a darker line between
 * floor boards, a ceiling and skirting near the wall's colour, lamps tinted by the accent, a dark background, and
 * lettering on the accent wall that reads well (contrast at least 4.5 for the name, at least 3 for the line under it).
 * Pure, so the page can call it on every change.
 */

export type BaseColours = Pick<RoomPalette, "wall" | "accent" | "floor">;

const WHITE = "#ffffff";
const BLACK = "#000000";
/** The section's name on the accent wall: as clear as body text. */
export const BANNER_TEXT_CONTRAST = 4.5;
/** The least the database's palettes need for both lines (large text). */
export const BANNER_MIN_CONTRAST = 3;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) =>
  `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("")}`;

/** `a` moved towards `b` by `t` (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [channels(a), channels(b)];
  return toHex(x.map((c, i) => c + (y[i] - c) * t));
}

/** Whether light lettering reads better on this colour than dark lettering. */
export function isDark(hex: string): boolean {
  return contrast(hex, WHITE) >= contrast(hex, BLACK);
}

/**
 * Lettering for `background`: a tint of it towards white (on a dark colour) or black (on a light one), the softest
 * of `steps` that reaches `least`; pure white or black when none does (which always reaches 4.5).
 */
function lettering(background: string, least: number, steps: number[]): string {
  const towards = isDark(background) ? WHITE : BLACK;
  for (const t of steps) {
    const colour = mix(background, towards, t);
    if (contrast(colour, background) >= least) return colour;
  }
  return towards;
}

/** The eleven colours of a room from its wall, accent and floor (lower-case #rrggbb). */
export function derivePalette(base: BaseColours): RoomPalette {
  const wall = base.wall.toLowerCase();
  const accent = base.accent.toLowerCase();
  const floor = base.floor.toLowerCase();
  const darkWall = isDark(wall);
  const light = mix(accent, "#fff3e0", darkWall ? 0.55 : 0.8);
  return {
    wall,
    accent,
    floor,
    floorLine: isDark(floor) ? mix(floor, WHITE, 0.14) : mix(floor, BLACK, 0.18),
    ceiling: darkWall ? mix(wall, BLACK, 0.18) : mix(wall, WHITE, 0.6),
    skirting: darkWall ? mix(wall, WHITE, 0.12) : mix(wall, BLACK, 0.12),
    light,
    laylight: darkWall ? mix(wall, accent, 0.45) : mix(light, WHITE, 0.6),
    background: mix(mix(wall, accent, 0.3), BLACK, 0.82),
    bannerText: lettering(accent, BANNER_TEXT_CONTRAST, [0.92, 0.96]),
    bannerSub: lettering(accent, BANNER_MIN_CONTRAST, [0.7, 0.75, 0.8, 0.85, 0.9, 0.95]),
  };
}

/** Whether the lettering on the accent wall reads: both lines at least BANNER_MIN_CONTRAST. */
export function bannerReads(colours: Pick<RoomPalette, "accent" | "bannerText" | "bannerSub">): boolean {
  return (
    contrast(colours.bannerText, colours.accent) >= BANNER_MIN_CONTRAST &&
    contrast(colours.bannerSub, colours.accent) >= BANNER_MIN_CONTRAST
  );
}

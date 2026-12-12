import { z } from "zod";

/** Exhibition sections, from the Drive folder layout (2D/anime, 2D/manga, 2D/game, Chân dung). Field name kept as `theme`. */
export const THEMES = [
  { id: "anime", label: "Anime" },
  { id: "manga", label: "Manga" },
  { id: "game", label: "Game" },
  { id: "chan-dung", label: "Chân dung" },
] as const;

export const ThemeIdSchema = z.enum(THEMES.map((t) => t.id) as [ThemeId, ...ThemeId[]]);
export type ThemeId = (typeof THEMES)[number]["id"];

export function themeLabel(id: ThemeId): string {
  return THEMES.find((t) => t.id === id)?.label ?? id;
}

export function isThemeId(value: unknown): value is ThemeId {
  return ThemeIdSchema.safeParse(value).success;
}

/** Artist name used until the real name is confirmed (and for students who prefer not to be named). */
export const ANONYMOUS_ARTIST = "Ẩn danh";

/** One-line summary for search results and link previews when the student wrote no description. */
export function summarizeArtwork(a: { title: string; theme: ThemeId; medium?: MediumId; artistName: string }): string {
  const medium = a.medium ? `, vẽ bằng ${mediumLabel(a.medium).toLowerCase()}` : "";
  const artist = a.artistName === ANONYMOUS_ARTIST ? "" : `, của ${a.artistName}`;
  return `${a.title}: tranh khu ${themeLabel(a.theme)}${medium}${artist}.`;
}

/** What the work is drawn with: a second way to browse, across sections. */
export const MEDIUMS = [
  { id: "but-bi-xanh", label: "Bút bi xanh" },
  { id: "but-bi-mau", label: "Bút bi màu" },
  { id: "chi-mau", label: "Chì màu" },
  { id: "chi-than", label: "Chì than" },
  { id: "mau-nuoc", label: "Màu nước" },
] as const;

export const MediumIdSchema = z.enum(MEDIUMS.map((m) => m.id) as [MediumId, ...MediumId[]]);
export type MediumId = (typeof MEDIUMS)[number]["id"];

export function mediumLabel(id: MediumId): string {
  return MEDIUMS.find((m) => m.id === id)?.label ?? id;
}

export function isMediumId(value: unknown): value is MediumId {
  return MediumIdSchema.safeParse(value).success;
}

/**
 * pending: waiting for review, never public.
 * approved: shown in the exhibition.
 * rejected: refused by an admin, never public.
 * hidden / removed: was public; its old link and QR code show a notice instead.
 */
export const ArtworkStatusSchema = z.enum(["pending", "approved", "rejected", "hidden", "removed"]);
export type ArtworkStatus = z.infer<typeof ArtworkStatusSchema>;

/**
 * The public code is the artwork's permanent id in its URL and QR code.
 * It never changes when the title or description is edited, so printed QR codes keep working.
 */
export const ArtworkCodeSchema = z.string().regex(/^[a-z0-9]{6}$/, "Mã tác phẩm gồm 6 ký tự a-z, 0-9");

export const ArtworkSchema = z.object({
  code: ArtworkCodeSchema,
  title: z.string().trim().min(1).max(120),
  theme: ThemeIdSchema,
  medium: MediumIdSchema.optional(),
  /** The game, anime or manga the character comes from, for fan art (e.g. "Genshin Impact"). */
  fandom: z.string().trim().min(1).max(80).optional(),
  /** Display name only: no class, school, address or phone number is stored or shown. */
  artistName: z.string().trim().min(1).max(60),
  description: z.string().trim().max(2000).optional(),
  /** Commentary text: read on the page and spoken by the narration player. */
  narration: z.string().trim().max(3000).optional(),
  /** A recorded or pre-generated audio file. Takes priority over speaking `narration`. */
  audioUrl: z.string().optional(),
  imageUrl: z.string().min(1),
  imageWidth: z.number().int().positive(),
  imageHeight: z.number().int().positive(),
  /** A smaller copy (longest side about 1024 px) for the 3D room, so phones do not load full-size images. */
  textureUrl: z.string().min(1).optional(),
  /** Link preview for social apps: 1200×630 JPG, the picture whole on the wall colour (`npm run images`). */
  shareImageUrl: z.string().min(1).optional(),
  /**
   * Photos taken while drawing, already aligned to the same frame and size as `imageUrl`, from the first
   * step to the finished picture (see /lab/process). Played as a step-by-step reveal.
   */
  processFrames: z.array(z.string().min(1)).min(2).max(8).optional(),
  status: ArtworkStatusSchema,
  createdAt: z.iso.datetime(),
});
export type Artwork = z.infer<typeof ArtworkSchema>;

/** What the public site and API may expose: approved works, without moderation fields. */
export const PublicArtworkSchema = ArtworkSchema.omit({ status: true });
export type PublicArtwork = z.infer<typeof PublicArtworkSchema>;

export const TourSchema = z.object({
  title: z.string().min(1),
  intro: z.string().optional(),
  stops: z
    .array(z.object({ code: ArtworkCodeSchema, note: z.string().optional() }))
    .min(1),
});
export type Tour = z.infer<typeof TourSchema>;

import { z } from "zod";

export const THEMES = [
  { id: "phong-canh", label: "Phong cảnh" },
  { id: "chan-dung", label: "Chân dung" },
  { id: "lich-su", label: "Lịch sử" },
  { id: "dong-vat", label: "Động vật" },
  { id: "sang-tao", label: "Sáng tạo tự do" },
] as const;

export const ThemeIdSchema = z.enum(THEMES.map((t) => t.id) as [ThemeId, ...ThemeId[]]);
export type ThemeId = (typeof THEMES)[number]["id"];

export function themeLabel(id: ThemeId): string {
  return THEMES.find((t) => t.id === id)?.label ?? id;
}

export function isThemeId(value: unknown): value is ThemeId {
  return ThemeIdSchema.safeParse(value).success;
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

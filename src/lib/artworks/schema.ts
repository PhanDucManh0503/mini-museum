import { z } from "zod";
import type { Text } from "../i18n/lang.ts";
import { MediumIdSchema, MediumNameSchema } from "./mediums.ts";
import { SectionIdSchema, SectionTagSchema, type SectionId, type SectionTag } from "./sections.ts";

export type ThemeId = SectionId;

/** Artist name used until the real name is confirmed (and for students who prefer not to be named). */
export const ANONYMOUS_ARTIST = "Ẩn danh";

/** An artist's name in the interface's language: a name stays as it is, "Ẩn danh" is a word. */
export function artistNameIn(lang: "vi" | "en", name: string): string {
  return lang === "en" && name === ANONYMOUS_ARTIST ? "Anonymous" : name;
}

/** One-line summary for search results and link previews when the student wrote no description. */
export function summarizeArtwork(a: {
  title: string;
  section: SectionTag;
  mediumName?: Text;
  artistName: string;
}): string {
  const medium = a.mediumName ? `, vẽ bằng ${a.mediumName.vi.toLowerCase()}` : "";
  const artist = a.artistName === ANONYMOUS_ARTIST ? "" : `, của ${a.artistName}`;
  return `${a.title}: tranh khu ${a.section.name.vi}${medium}${artist}.`;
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
  /** The section's id (./sections.ts). Field name kept from when sections were fixed themes. */
  theme: SectionIdSchema,
  medium: MediumIdSchema.optional(),
  /** The game, anime or manga the character comes from, for fan art (e.g. "Genshin Impact"). */
  fandom: z.string().trim().min(1).max(80).optional(),
  /** Display name only: no class, school, address or phone number is stored or shown. */
  artistName: z.string().trim().min(1).max(60),
  description: z.string().trim().max(2000).optional(),
  /** Commentary text: read on the page and spoken by the narration player. */
  narration: z.string().trim().max(3000).optional(),
  /** English translations of `description` and `narration`, shown and spoken when the interface is in English. */
  descriptionEn: z.string().trim().max(2000).optional(),
  narrationEn: z.string().trim().max(3000).optional(),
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

/**
 * What the public site and API may expose: approved works, without moderation fields, with what pages show of their
 * section and medium.
 */
export const PublicArtworkSchema = ArtworkSchema.omit({ status: true }).extend({
  section: SectionTagSchema,
  /** The medium's name (./mediums.ts), with `medium`. */
  mediumName: MediumNameSchema.optional(),
});
export type PublicArtwork = z.infer<typeof PublicArtworkSchema>;

export const TourSchema = z.object({
  title: z.string().min(1),
  intro: z.string().optional(),
  /** English versions, shown when the interface is in English. */
  titleEn: z.string().min(1).optional(),
  introEn: z.string().optional(),
  stops: z
    .array(z.object({ code: ArtworkCodeSchema, note: z.string().optional(), noteEn: z.string().optional() }))
    .min(1),
});
export type Tour = z.infer<typeof TourSchema>;

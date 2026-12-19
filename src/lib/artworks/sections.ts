/**
 * The exhibition's sections (DB.11): kept in the database (`themes`, supabase/schema.sql), or in sample.json without
 * Supabase, never in the code, so admins can add, rename or close one without a deploy. Read through
 * repository.listSections(). A work's `theme` is a section's id; each work also carries what pages show of its
 * section (SectionTag), so a card, a work page or a 3D room needs no list.
 *
 * Pure and imported with relative paths: also used by scripts that run in plain Node (scripts/ai-eval.mts).
 */
import { z } from "zod";
import type { Text } from "../i18n/lang.ts";

/** Lower-case words joined by hyphens ("chan-dung"); "lobby" is the 3D gallery's hall. */
export const SectionIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Mã khu chỉ gồm chữ thường, số và gạch nối")
  .min(2)
  .max(30)
  .refine((id) => id !== "lobby", "Mã khu không được là lobby");
export type SectionId = string;

export const SectionSchema = z.object({
  id: SectionIdSchema,
  label: z.string().trim().min(1).max(40),
  en: z.string().trim().min(1).max(40),
  /** What belongs here: shown to students picking a section, and the AI's hint. */
  description: z.string().trim().max(300).optional(),
  /** Starts the 3D room codes ("G.2"). */
  letter: z.string().regex(/^[A-Z]$/),
  /** A colour set of the 3D rooms, by id (./palettes.ts, `palettes` table); an unknown one gets the default. */
  palette: z.string().min(1).max(30),
  /** Whether new works may be put here; a closed section's works stay on show. */
  accepting: z.boolean(),
  /** What visitors read about the section (DB.12): its gallery page and its 3D room. */
  intro: z.string().trim().min(1).max(500).optional(),
  introEn: z.string().trim().min(1).max(500).optional(),
  /**
   * Its picture: one of its works on show (by code), or a picture uploaded for it (a path in the SECTION_BUCKET,
   * ./buckets.ts), never both. With neither, pages take its first work.
   */
  coverCode: z.string().length(6).optional(),
  coverPath: z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]{1,64}\.webp$/).optional(),
});
export type Section = z.infer<typeof SectionSchema>;

/** What a work carries of its section. */
export const SectionTagSchema = z.object({
  name: z.object({ vi: z.string().min(1), en: z.string().min(1) }),
  letter: z.string(),
  palette: z.string(),
});
export type SectionTag = { name: Text; letter: string; palette: string };

/**
 * The section with this id. One the list no longer has (a row that failed to load) gets a stand-in named by its id,
 * so a page shows the work rather than failing.
 */
export function sectionOf(sections: readonly Section[], id: string): Section {
  return (
    sections.find((s) => s.id === id) ?? {
      id,
      label: id,
      en: id,
      letter: id.charAt(0).toUpperCase() || "X",
      palette: "",
      accepting: false,
    }
  );
}

export function sectionText(sections: readonly Section[], id: string): Text {
  const section = sectionOf(sections, id);
  return { vi: section.label, en: section.en };
}

export function sectionLabel(sections: readonly Section[], id: string): string {
  return sectionOf(sections, id).label;
}

export function sectionTag(sections: readonly Section[], id: string): SectionTag {
  const section = sectionOf(sections, id);
  return { name: { vi: section.label, en: section.en }, letter: section.letter, palette: section.palette };
}

/** Sections a new work may be put in. */
export function acceptingSections(sections: readonly Section[]): Section[] {
  return sections.filter((s) => s.accepting);
}

/**
 * Whether a work may be put in section `id`: one that is accepting works, or the section it is already in (a student
 * editing a work in a section that has since closed keeps it there). Admins may use closed ones too.
 */
export function mayChooseSection(
  sections: readonly Section[],
  id: string,
  options: { current?: string; admin?: boolean } = {},
): boolean {
  const section = sections.find((s) => s.id === id);
  if (!section) return false;
  return section.accepting || options.admin === true || id === options.current;
}

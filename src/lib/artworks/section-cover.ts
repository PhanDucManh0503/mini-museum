/**
 * A section's picture (DB.12), for the home page's section cards, the gallery's section header and /admin/themes: the
 * work admins picked, else the picture they uploaded, else the section's first work. Pure: no server code, so client
 * components may import it.
 */
import { SECTION_BUCKET } from "./buckets.ts";
import type { PublicArtwork } from "./schema.ts";
import type { Section } from "./sections.ts";

export type SectionCover = { kind: "work"; artwork: PublicArtwork } | { kind: "picture"; url: string } | null;

/** The link of a file in the sections bucket. */
export function sectionPictureUrl(supabaseUrl: string, path: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/${SECTION_BUCKET}/${path}`;
}

/**
 * `works`: the section's works on show, in the exhibition's order. The work picked must be one of them (a work hidden
 * since is skipped). An uploaded picture needs the project's URL; without Supabase (the sample) there is none.
 */
export function sectionCover(
  section: Pick<Section, "coverCode" | "coverPath">,
  works: readonly PublicArtwork[],
  supabaseUrl?: string,
): SectionCover {
  const picked = section.coverCode ? works.find((w) => w.code === section.coverCode) : undefined;
  if (picked) return { kind: "work", artwork: picked };
  if (section.coverPath && supabaseUrl) {
    return { kind: "picture", url: sectionPictureUrl(supabaseUrl, section.coverPath) };
  }
  return works[0] ? { kind: "work", artwork: works[0] } : null;
}

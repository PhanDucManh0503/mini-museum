import type { Published } from "./published";
import type { Artwork } from "./schema";
import { sectionTag, type Section, type SectionTag } from "./sections";

/** A work on show, with what pages show of its section. */
export type ShownArtwork = Artwork & { section: SectionTag };

/**
 * The exhibition as the repository reads it, from one source: the database (./published.ts) when Supabase is
 * configured, the sample (./sample.ts) when it is not. Never both: the real site shows only what admins keep in the
 * database. Pure, so the rule is tested on its own (sources.test.ts).
 */
export type Collection = {
  /** Every work on show. */
  works: ShownArtwork[];
  /** Works that were public: their page shows a notice. */
  gone: Record<string, "hidden" | "removed">;
  /** Codes of the works with an account, by the public code of the student who drew them. */
  byArtist: Record<string, string[]>;
  /** Codes of the works on show that belong to no account: imported from the exhibition's Drive folder (DB.6). */
  imported: string[];
};

export function toCollection(published: Published, sections: readonly Section[]): Collection {
  const result: Collection = { works: [], gone: {}, byArtist: {}, imported: [] };
  for (const { artwork, artistCode } of published.works) {
    result.works.push({ ...artwork, section: sectionTag(sections, artwork.theme) });
    if (artistCode) (result.byArtist[artistCode] ??= []).push(artwork.code);
    else result.imported.push(artwork.code);
  }
  for (const { code, status } of published.gone) result.gone[code] = status;
  return result;
}

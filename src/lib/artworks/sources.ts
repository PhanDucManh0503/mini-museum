import type { Published } from "./published";
import type { Artwork } from "./schema";

/**
 * The exhibition from its two sources while DB.6 is under way: the database (./published.ts) and catalog.json
 * (./catalog.ts). `npm run import:supabase` copies the catalog's works into the database with the same codes, after
 * which admins change them there (hide, edit, show again); so for a code the database has, the database wins, even
 * when it says hidden. The catalog fills in only the codes not imported yet: a fresh checkout, CI without Supabase, or
 * a project where the import has not run. Pure, so the rule is tested on its own (sources.test.ts).
 */
export type Collection = {
  /** Every work on show. */
  works: Artwork[];
  /** Works that were public: their page shows a notice. */
  gone: Record<string, "hidden" | "removed">;
  /** Codes of the works with an account, by the public code of the student who drew them. */
  byArtist: Record<string, string[]>;
};

export function mergeSources(catalog: Artwork[], published: Published): Collection {
  const fromCatalog = new Map(catalog.map((a) => [a.code, a]));
  const inDatabase = new Set([...published.works.map((w) => w.artwork.code), ...published.gone.map((g) => g.code)]);
  const result: Collection = { works: [], gone: {}, byArtist: {} };

  for (const { artwork, artistCode } of published.works) {
    // The drawing's steps have no place in the database until QV.4: keep the catalog's.
    const frames = fromCatalog.get(artwork.code)?.processFrames;
    result.works.push(frames && !artwork.processFrames ? { ...artwork, processFrames: frames } : artwork);
    if (artistCode) (result.byArtist[artistCode] ??= []).push(artwork.code);
  }
  for (const { code, status } of published.gone) result.gone[code] = status;

  for (const a of catalog) {
    if (inDatabase.has(a.code)) continue;
    if (a.status === "approved") result.works.push(a);
    else if (a.status === "hidden" || a.status === "removed") result.gone[a.code] = a.status;
  }
  return result;
}

import { z } from "zod";
import sample from "./sample.json";
import type { PageStatus } from "./page-status";
import { toPageStatus } from "./page-status";
import type { Published } from "./published";
import { ArtworkSchema, TourSchema, type Artwork, type Tour } from "./schema";

/**
 * The sample exhibition: what the site shows when Supabase is not configured (a fresh checkout, CI's usual job, e2e
 * tests on a laptop). The real site never reads it: with Supabase configured, works and the tour come from the
 * database only (./repository.ts), and admins change them on /admin.
 *
 * sample.json holds the 37 works first imported from the exhibition's Google Drive folder (`npm run import:drive`,
 * pictures in public/artworks/) and the first tour. It is also what `npm run import:supabase` copies into a project
 * (the works it does not have yet, and the tour if none is saved), so a new project starts from the same exhibition.
 *
 * Validated at load, so a typo or a failed image (imageWidth 0) fails the build loudly. Import-only fields (`drive`)
 * are dropped by the schema.
 */
export const SAMPLE_ARTWORKS: Artwork[] = z.array(ArtworkSchema).parse(sample.artworks);

export const SAMPLE_TOUR: Tour = TourSchema.parse(sample.tour);

const known = new Set(SAMPLE_ARTWORKS.map((a) => a.code));
const unknown = SAMPLE_TOUR.stops.filter((s) => !known.has(s.code)).map((s) => s.code);
if (unknown.length) throw new Error(`The sample tour has stops that are not in sample.json: ${unknown.join(", ")}`);

/** The sample works as the database would give them: none belongs to an account. */
export function samplePublished(): Published {
  const published: Published = { works: [], gone: [] };
  for (const a of SAMPLE_ARTWORKS) {
    if (a.status === "approved") published.works.push({ artwork: a, artistCode: null });
    else if (a.status === "hidden" || a.status === "removed") published.gone.push({ code: a.code, status: a.status });
  }
  return published;
}

/** What a sample work's link opens, or null when the sample has no such code. */
export function sampleStatus(code: string): PageStatus | null {
  const work = SAMPLE_ARTWORKS.find((a) => a.code === code);
  return work ? toPageStatus(work.status) : null;
}

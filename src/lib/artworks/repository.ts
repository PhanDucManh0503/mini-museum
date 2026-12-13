/**
 * Data access for artworks. Pages, route handlers and (later) server actions read data only through here.
 * Two sources until DB.6 moves the first into the database: ./catalog (the works imported from the exhibition's Drive
 * folder) and the works students posted that an admin approved (./published, from Supabase). A code is in one or the
 * other, never both (the server avoids the catalog's codes when it makes one); if it ever were, the catalog wins.
 * Commentaries admins set on /admin/narration (./narrations, P3.7) replace a work's own, whichever source it is from.
 *
 * Every read is wrapped in "use cache" and tagged "artworks", so approving, hiding or editing a work can
 * refresh pages with revalidateTag("artworks").
 */
import { cacheLife, cacheTag } from "next/cache";
import { ARTWORKS, TOUR } from "./catalog";
import { collectionSlug } from "./collections";
import { fetchNarrations, withNarration } from "./narrations";
import { approvedPublishedCodes, fetchPublished, publishedCodeExists } from "./published";
import { normalizeForSearch } from "./search";
import { fetchTour, resolveStops } from "./tours";
import {
  PublicArtworkSchema,
  mediumLabel,
  themeLabel,
  type Artwork,
  type MediumId,
  type PublicArtwork,
  type ThemeId,
} from "./schema";

export const ARTWORKS_CACHE_TAG = "artworks";

export type ArtworkLookup =
  | { kind: "found"; artwork: PublicArtwork }
  | { kind: "unavailable"; reason: "hidden" | "removed" }
  | { kind: "not_found" };

export type TourStop = { step: number; note?: string; noteEn?: string; artwork: PublicArtwork };

/** Drops moderation fields (and anything else not in the public schema) before data leaves the server. */
function toPublic(artwork: Artwork): PublicArtwork {
  return PublicArtworkSchema.parse(artwork);
}

/**
 * Typed without diacritics ("voi"): ignore diacritics, so it finds "voi", "Võ", "với".
 * Typed with diacritics ("voi" vs "Võ"): the visitor meant that exact word, so match the diacritics too.
 */
function searchMatcher(q: string | undefined): (text: string) => boolean {
  const query = q?.trim().toLowerCase().normalize("NFC");
  if (!query) return () => true;
  if (normalizeForSearch(query) !== query) {
    return (text) => text.toLowerCase().normalize("NFC").includes(query);
  }
  return (text) => normalizeForSearch(text).includes(query);
}

/** The catalog's approved works. */
function catalogApproved(): Artwork[] {
  return ARTWORKS.filter((a) => a.status === "approved");
}

type Collection = {
  /** Every approved work, from both sources. */
  works: Artwork[];
  /** Works that were public: their page shows a notice. */
  gone: Record<string, "hidden" | "removed">;
  /** Codes of the posted works, by the public code of the student who drew them. */
  byArtist: Record<string, string[]>;
};

/** Both sources put together; the functions below read only this. */
async function collection(): Promise<Collection> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const [published, narrations] = await Promise.all([fetchPublished(), fetchNarrations()]);
  const inCatalog = new Set(ARTWORKS.map((a) => a.code));
  const result: Collection = { works: catalogApproved(), gone: {}, byArtist: {} };
  for (const a of ARTWORKS) if (a.status === "hidden" || a.status === "removed") result.gone[a.code] = a.status;
  for (const { artwork, artistCode } of published.works) {
    if (inCatalog.has(artwork.code)) continue;
    result.works.push(artwork);
    if (artistCode) (result.byArtist[artistCode] ??= []).push(artwork.code);
  }
  for (const { code, status } of published.gone) if (!inCatalog.has(code)) result.gone[code] = status;
  result.works = result.works.map((a) => withNarration(a, narrations.get(a.code)));
  return result;
}

/** Words a visitor may search for: title, artist, section, medium, the game/anime it comes from, description. */
function searchText(a: Artwork): string {
  return [a.title, a.artistName, themeLabel(a.theme), a.medium && mediumLabel(a.medium), a.fandom, a.description]
    .filter(Boolean)
    .join(" ");
}

/**
 * Approved works, newest first, optionally filtered by section, medium and collection (slug of `fandom`, see
 * collections.ts), and by a search (see searchText).
 */
export async function listArtworks(
  filter: { theme?: ThemeId; medium?: MediumId; collection?: string; q?: string } = {},
): Promise<PublicArtwork[]> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const matches = searchMatcher(filter.q);
  return (await collection()).works
    .filter((a) => !filter.theme || a.theme === filter.theme)
    .filter((a) => !filter.medium || a.medium === filter.medium)
    .filter((a) => !filter.collection || (a.fandom && collectionSlug(a.fandom) === filter.collection))
    .filter((a) => matches(searchText(a)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toPublic);
}

/**
 * The names in "Nhân vật từ" (fandom) of approved works, most used first, as suggestions in the posting form (P2.4),
 * so a new drawing joins an existing collection instead of starting one spelled differently.
 */
export async function listFandoms(): Promise<string[]> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const counts = new Map<string, number>();
  for (const a of (await collection()).works) if (a.fandom) counts.set(a.fandom, (counts.get(a.fandom) ?? 0) + 1);
  return [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "vi")).map(([name]) => name);
}

/**
 * A student's approved works, newest first, for their public profile /artists/<publicCode> (P2.3). Looked up by the
 * profile's public code, never by account id, which stays inside the database. The catalog's imported works are by
 * "Ẩn danh" and belong to no account; linking them to accounts, if wanted, is DB.6.
 */
export async function listArtworksByArtist(publicCode: string): Promise<PublicArtwork[]> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const { works, byArtist } = await collection();
  const codes = new Set(byArtist[publicCode] ?? []);
  return works
    .filter((a) => codes.has(a.code))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toPublic);
}

/** Pending and rejected works are reported as not found, so their existence is never revealed. */
export async function getArtworkByCode(code: string): Promise<ArtworkLookup> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const { works, gone } = await collection();
  const artwork = works.find((a) => a.code === code);
  if (artwork) return { kind: "found", artwork: toPublic(artwork) };
  if (gone[code]) return { kind: "unavailable", reason: gone[code] };
  return { kind: "not_found" };
}

/** Codes that have a public page (approved, or hidden/removed showing a notice). Used to prerender pages. */
export async function listPublicCodes(): Promise<string[]> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const { works, gone } = await collection();
  return [...works.map((a) => a.code), ...Object.keys(gone)];
}

/**
 * Whether a work's page or a tour step exists, for src/proxy.ts. With Cache Components a page's own notFound() runs
 * after the page has started streaming with a 200, so a mistyped code on a printed label would answer 200; the proxy
 * asks here first and answers 404 before anything is sent. Uncached and cheap on purpose: a catalog code is answered
 * from memory, any other is one lookup by code in Supabase, never a full read.
 */
export async function artworkPageExists(code: string): Promise<boolean> {
  const inCatalog = ARTWORKS.find((a) => a.code === code);
  if (inCatalog) return inCatalog.status !== "pending" && inCatalog.status !== "rejected";
  return publishedCodeExists(code);
}

export async function tourStepExists(step: string): Promise<boolean> {
  if (!/^[1-9]\d*$/.test(step)) return false;
  const n = Number(step);
  const { stops } = (await fetchTour())?.tour ?? TOUR;
  if (n > stops.length) return false;
  // Same rule as getTour: stops whose work is not on show are skipped. The catalog's works are answered from memory;
  // the others take one lookup, only when the catalog's alone are too few.
  const shown = new Set(catalogApproved().map((a) => a.code));
  const counted = (isShown: (code: string) => boolean) => stops.filter((s) => isShown(s.code)).length >= n;
  if (counted((c) => shown.has(c))) return true;
  const others = stops.map((s) => s.code).filter((c) => !ARTWORKS.some((a) => a.code === c));
  if (others.length === 0) return false;
  const published = await approvedPublishedCodes(others);
  return counted((c) => shown.has(c) || published.has(c));
}

export type ExhibitEntry = { number: number; note?: string; noteEn?: string; artwork: PublicArtwork };

/**
 * Every approved work in hanging order: the tour first, then the rest, newest first. `number` is the work's
 * number on its printed label, so "next work" on a phone is also the next one on the wall, and the 3D gallery
 * hangs them in the same order.
 */
export async function getExhibitionOrder(): Promise<ExhibitEntry[]> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const [tour, all] = await Promise.all([getTour(), listArtworks()]);
  const inTour = new Set(tour.stops.map((s) => s.artwork.code));
  return [
    ...tour.stops.map((s) => ({ note: s.note, noteEn: s.noteEn, artwork: s.artwork })),
    ...all.filter((a) => !inTour.has(a.code)).map((artwork) => ({ artwork })),
  ].map((entry, i) => ({ number: i + 1, ...entry }));
}

/**
 * The guided tour: the one admins saved on /admin/tour (P3.6), or the default in ./catalog.ts. Its stops may be any
 * work on show, the catalog's or a student's; stops whose work is no longer shown are skipped.
 */
export async function getTour(): Promise<{
  title: string;
  intro?: string;
  titleEn?: string;
  introEn?: string;
  stops: TourStop[];
}> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const [stored, { works }] = await Promise.all([fetchTour(), collection()]);
  const tour = stored?.tour ?? TOUR;
  const stops: TourStop[] = resolveStops(tour, works).map((s) => ({ ...s, artwork: toPublic(s.artwork) }));
  return { title: tour.title, intro: tour.intro, titleEn: tour.titleEn, introEn: tour.introEn, stops };
}

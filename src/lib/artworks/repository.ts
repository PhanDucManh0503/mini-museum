/**
 * Data access for artworks. Pages, route handlers and (later) server actions read data only through here.
 * ./catalog (imported from the exhibition's Drive folder) is the source until the database is connected; swapping it for Supabase
 * should only change the bodies of these functions, not their signatures.
 *
 * Every public read is wrapped in "use cache" and tagged "artworks", so approving, hiding or editing a work can
 * refresh pages with revalidateTag("artworks"). The one exception is listMyArtworks: a student's own works, read
 * per request and never cached, so one child's list can never be served to another.
 */
import { cacheLife, cacheTag } from "next/cache";
import { getCurrentUserId } from "@/lib/auth/session";
import { adminSupabase } from "@/lib/supabase/admin";
import { serverSupabase } from "@/lib/supabase/server";
import { ARTWORKS, TOUR } from "./catalog";
import { collectionSlug } from "./collections";
import { isArtworkRowStatus, type ArtworkRowStatus } from "./owner-status";
import { normalizeForSearch } from "./search";
import { thumbPath } from "./thumbnail";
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

function approved(): Artwork[] {
  return ARTWORKS.filter((a) => a.status === "approved");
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
  return approved()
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
  for (const a of approved()) if (a.fandom) counts.set(a.fandom, (counts.get(a.fandom) ?? 0) + 1);
  return [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "vi")).map(([name]) => name);
}

/** One of the signed-in student's own works, as "Tác phẩm của tôi" (P2.5) shows it. */
export type MyArtwork = {
  code: string;
  title: string;
  theme: ThemeId;
  status: ArtworkRowStatus;
  /** The teacher's reason or request, for changes_requested, rejected, hidden, removed. */
  reviewNote: string | null;
  submittedAt: string;
  /** A link to the small picture, valid for an hour; null when there is none (works sent before P2.5). */
  thumbUrl: string | null;
};

const THUMB_LINK_SECONDS = 60 * 60;

/**
 * The signed-in student's works, newest first: every status, without abandoned drafts. Read with the student's own
 * session, so row level security returns only their rows even if this query were wrong; the owner filter stays for
 * when admins can read more (P3). The small pictures live in the private originals bucket: the server signs a
 * short-lived link for each, only for rows that query returned.
 */
export async function listMyArtworks(): Promise<MyArtwork[]> {
  const userId = await getCurrentUserId();
  const supabase = await serverSupabase();
  if (!userId || !supabase) return [];
  const { data, error } = await supabase
    .from("artworks")
    .select("code, title, theme, status, review_note, submitted_at, original_path")
    .eq("owner_id", userId)
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not read own artworks: ${error.message}`);

  const rows = data.filter((r) => isArtworkRowStatus(r.status) && r.original_path);
  const paths = rows.map((r) => thumbPath(r.original_path as string));
  const links = new Map<string, string>();
  const admin = adminSupabase();
  if (admin && paths.length > 0) {
    const signed = await admin.storage.from("originals").createSignedUrls(paths, THUMB_LINK_SECONDS);
    // A missing file (a work sent before thumbnails existed) comes back with its own error and no link.
    for (const s of signed.data ?? []) if (s.path && s.signedUrl && !s.error) links.set(s.path, s.signedUrl);
  }

  return rows.map((r, i) => ({
    code: r.code,
    title: r.title,
    theme: r.theme,
    status: r.status as ArtworkRowStatus,
    reviewNote: r.review_note,
    submittedAt: r.submitted_at as string,
    thumbUrl: links.get(paths[i]) ?? null,
  }));
}

/**
 * A student's approved works, newest first, for their public profile /artists/<publicCode> (P2.3). Looked up by the
 * profile's public code, never by account id, which stays inside the database.
 *
 * Empty for now: works have no owner until students post them (P2.4) and this file reads Supabase (DB.5). The
 * catalog's imported works are by "Ẩn danh"; linking them to accounts, if wanted, is DB.6.
 */
export async function listArtworksByArtist(publicCode: string): Promise<PublicArtwork[]> {
  void publicCode;
  return [];
}

/** Pending and rejected works are reported as not found, so their existence is never revealed. */
export async function getArtworkByCode(code: string): Promise<ArtworkLookup> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const artwork = ARTWORKS.find((a) => a.code === code);
  if (!artwork || artwork.status === "pending" || artwork.status === "rejected") {
    return { kind: "not_found" };
  }
  if (artwork.status === "hidden" || artwork.status === "removed") {
    return { kind: "unavailable", reason: artwork.status };
  }
  return { kind: "found", artwork: toPublic(artwork) };
}

/** Codes that have a public page (approved, or hidden/removed showing a notice). Used to prerender pages. */
export async function listPublicCodes(): Promise<string[]> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  return ARTWORKS.filter((a) => a.status !== "pending" && a.status !== "rejected").map((a) => a.code);
}

/**
 * Whether a work's page or a tour step exists, for src/proxy.ts. With Cache Components a page's own notFound() runs
 * after the page has started streaming with a 200, so a mistyped code on a printed label would answer 200; the proxy
 * asks here first and answers 404 before anything is sent. Uncached and cheap on purpose: with Supabase (DB.5) each is
 * one lookup by code, never a full read.
 */
export async function artworkPageExists(code: string): Promise<boolean> {
  return ARTWORKS.some((a) => a.code === code && a.status !== "pending" && a.status !== "rejected");
}

export async function tourStepExists(step: string): Promise<boolean> {
  const n = Number(step);
  if (!/^[1-9]\d*$/.test(step) || n > TOUR.stops.length) return false;
  // Same rule as getTour: stops whose work is no longer approved are skipped.
  const shown = new Set(approved().map((a) => a.code));
  return TOUR.stops.filter((s) => shown.has(s.code)).length >= n;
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

/** The guided tour with its stops resolved to approved works. Stops whose work is no longer shown are skipped. */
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

  const byCode = new Map(approved().map((a) => [a.code, a]));
  const stops: TourStop[] = [];
  for (const stop of TOUR.stops) {
    const artwork = byCode.get(stop.code);
    if (artwork) stops.push({ step: stops.length + 1, note: stop.note, noteEn: stop.noteEn, artwork: toPublic(artwork) });
  }
  return { title: TOUR.title, intro: TOUR.intro, titleEn: TOUR.titleEn, introEn: TOUR.introEn, stops };
}

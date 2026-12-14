/**
 * Data access for artworks. Pages, route handlers and (later) server actions read data only through here.
 * Two sources until DB.6 is finished: the database (./published: students' approved works, and the catalog's works
 * once `npm run import:supabase` has copied them in) and ./catalog (catalog.json, the works imported from the
 * exhibition's Drive folder). For a code the database has, the database wins; the catalog fills in the rest
 * (./sources.ts). New codes never clash with the catalog's (./codes.ts). Commentaries admins set on /admin/narration
 * (./narrations, P3.7) replace a work's own, whichever source it is from.
 *
 * Every public read is wrapped in "use cache" and tagged "artworks", so approving, hiding or editing a work can
 * refresh pages with publicPagesChanged() (./public-pages.ts). The one exception is listMyArtworks: a student's own works, read
 * per request and never cached, so one child's list can never be served to another.
 */
import { cacheLife, cacheTag } from "next/cache";
import { getCurrentUserId } from "@/lib/auth/session";
import { serverSupabase } from "@/lib/supabase/server";
import { ARTWORKS, TOUR } from "./catalog";
import { collectionSlug } from "./collections";
import { fetchNarrations, withNarration } from "./narrations";
import { isArtworkRowStatus, type ArtworkRowStatus } from "./owner-status";
import { toPageStatus, type PageStatus } from "./page-status";
import { fetchPublished, publishedCodeStatus, publishedStatuses } from "./published";
import { normalizeForSearch } from "./search";
import { mergeSources, type Collection } from "./sources";
import { thumbPath } from "./thumbnail";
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

/** Both sources put together (./sources.ts); the functions below read only this. */
async function collection(): Promise<Collection> {
  "use cache";
  cacheTag(ARTWORKS_CACHE_TAG);
  cacheLife("hours");

  const [published, narrations] = await Promise.all([fetchPublished(), fetchNarrations()]);
  const result = mergeSources(ARTWORKS, published);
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
  /** When the student asked a teacher to take it down (P2.7), or null. */
  removalRequestedAt: string | null;
  /** Their edit of a work on show, waiting for an admin or refused (P2.11); null when there is none. */
  edit: MyEdit | null;
};

/** A student's edit of a work on show (P2.11), as artwork_edits keeps it. */
export type MyEdit = {
  status: "pending" | "rejected";
  /** The admin's reason, when refused. */
  reviewNote: string | null;
  submittedAt: string;
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  /** Whether it brings a new picture (still waiting: a refused edit's picture is deleted). */
  newPicture: boolean;
};

type EditRow = {
  artwork_id: string;
  status: string;
  review_note: string | null;
  submitted_at: string;
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  original_path: string | null;
};

/**
 * The student's edits of these works (P2.11), by work id, read with their own session: row level security returns
 * only edits of their own works. Before schema.sql is run again the table is missing: no edits, and the pages work.
 */
async function myEdits(supabase: NonNullable<Awaited<ReturnType<typeof serverSupabase>>>, ids: string[]) {
  const edits = new Map<string, MyEdit>();
  if (ids.length === 0) return edits;
  const { data, error } = await supabase
    .from("artwork_edits")
    .select("artwork_id, status, review_note, submitted_at, title, theme, medium, fandom, description, original_path")
    .in("artwork_id", ids)
    .overrideTypes<EditRow[], { merge: false }>();
  if (error) {
    console.error("[my-works] edits unreadable", error.message);
    return edits;
  }
  for (const e of data ?? []) {
    if (e.status !== "pending" && e.status !== "rejected") continue;
    edits.set(e.artwork_id, {
      status: e.status,
      reviewNote: e.review_note,
      submittedAt: e.submitted_at,
      title: e.title,
      theme: e.theme,
      medium: e.medium,
      fandom: e.fandom,
      description: e.description,
      newPicture: e.original_path !== null,
    });
  }
  return edits;
}

const THUMB_LINK_SECONDS = 60 * 60;

/**
 * Short-lived links to files in the private originals bucket, by path: small pictures, and the edit form's picture
 * and recording. Only call it with paths of rows the student's own session returned. A missing file (a work sent
 * before thumbnails existed) gets no link.
 */
async function signThumbnails(paths: string[]): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  if (paths.length === 0) return links;
  // Loaded here, not at the top: admin.ts is server-only, and modules that import this file for its public reads
  // (and their unit tests) must not pull the secret key client in.
  const { adminSupabase } = await import("@/lib/supabase/admin");
  const admin = adminSupabase();
  if (!admin) return links;
  const signed = await admin.storage.from("originals").createSignedUrls(paths, THUMB_LINK_SECONDS);
  for (const s of signed.data ?? []) if (s.path && s.signedUrl && !s.error) links.set(s.path, s.signedUrl);
  return links;
}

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
    .select("id, code, title, theme, status, review_note, submitted_at, original_path, removal_requested_at")
    .eq("owner_id", userId)
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not read own artworks: ${error.message}`);

  const rows = data.filter((r) => isArtworkRowStatus(r.status) && r.original_path);
  const paths = rows.map((r) => thumbPath(r.original_path as string));
  const links = await signThumbnails(paths);
  const edits = await myEdits(
    supabase,
    rows.filter((r) => r.status === "approved").map((r) => r.id),
  );

  return rows.map((r, i) => ({
    code: r.code,
    title: r.title,
    theme: r.theme,
    status: r.status as ArtworkRowStatus,
    reviewNote: r.review_note,
    submittedAt: r.submitted_at as string,
    thumbUrl: links.get(paths[i]) ?? null,
    removalRequestedAt: r.removal_requested_at,
    edit: edits.get(r.id) ?? null,
  }));
}

/** One of the signed-in student's works with everything its edit form needs (P2.6). */
export type MyArtworkDetails = MyArtwork & {
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  /** Its drawing-process photos (QV.3) and whether it has the student's own recording (3D.7). */
  processSteps: number;
  hasVoice: boolean;
  /**
   * For a work not on show yet, whose edit can redo them: a short-lived link to the full picture, which new process
   * photos are aligned onto, and to the recording, to listen to before keeping it. Null for a work on show.
   */
  pictureUrl: string | null;
  voiceUrl: string | null;
};

/** The signed-in student's work with this code, or null if there is none of theirs. Same rules as listMyArtworks. */
export async function getMyArtwork(code: string): Promise<MyArtworkDetails | null> {
  const userId = await getCurrentUserId();
  const supabase = await serverSupabase();
  if (!userId || !supabase) return null;
  const { data: r, error } = await supabase
    .from("artworks")
    // One string literal, so supabase-js can type the row from it.
    .select(
      "id, code, title, theme, medium, fandom, description, status, review_note, submitted_at, original_path, removal_requested_at, process_steps, audio_path",
    )
    .eq("owner_id", userId)
    .eq("code", code)
    .not("submitted_at", "is", null)
    .maybeSingle();
  if (error) throw new Error(`Could not read own artwork: ${error.message}`);
  if (!r || !r.original_path || !isArtworkRowStatus(r.status)) return null;

  const path = thumbPath(r.original_path);
  const redoes = r.status === "pending" || r.status === "changes_requested";
  const files = redoes ? [r.original_path, ...(r.audio_path ? [r.audio_path] : [])] : [];
  const links = await signThumbnails([path, ...files]);
  const edits = r.status === "approved" ? await myEdits(supabase, [r.id]) : new Map<string, MyEdit>();
  return {
    code: r.code,
    title: r.title,
    theme: r.theme,
    medium: r.medium,
    fandom: r.fandom,
    description: r.description,
    status: r.status,
    reviewNote: r.review_note,
    submittedAt: r.submitted_at,
    thumbUrl: links.get(path) ?? null,
    removalRequestedAt: r.removal_requested_at,
    edit: edits.get(r.id) ?? null,
    processSteps: r.process_steps,
    hasVoice: Boolean(r.audio_path),
    pictureUrl: redoes ? (links.get(r.original_path) ?? null) : null,
    voiceUrl: redoes && r.audio_path ? (links.get(r.audio_path) ?? null) : null,
  };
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
 * What a work's link opens, for src/proxy.ts: its page, the notice for a hidden or removed work, or (null) a 404.
 * With Cache Components a page's own notFound() runs after the page has started streaming with a 200, so a mistyped
 * code on a printed label would answer 200; and a cached page can still show a work an admin has just hidden (see
 * ./page-status.ts). So the proxy asks here first, on every request. Uncached and cheap on purpose: one lookup by
 * code in Supabase, never a full read. As in ./sources.ts, the database wins; a catalog work it does not have (not
 * imported yet) is answered from memory, and so is one whose lookup fails, so a printed QR code keeps working while
 * Supabase is down.
 */
export async function artworkPageStatus(code: string): Promise<PageStatus | null> {
  const inCatalog = ARTWORKS.find((a) => a.code === code);
  let inDatabase: PageStatus | null;
  try {
    inDatabase = await publishedCodeStatus(code);
  } catch (error) {
    if (!inCatalog) throw error;
    console.error(`[artworks] ${code} answered from catalog.json:`, error instanceof Error ? error.message : error);
    inDatabase = null;
  }
  return inDatabase ?? (inCatalog ? toPageStatus(inCatalog.status) : null);
}

/** Whether a tour step exists, for src/proxy.ts (same reason as artworkPageStatus). */
export async function tourStepExists(step: string): Promise<boolean> {
  if (!/^[1-9]\d*$/.test(step)) return false;
  const n = Number(step);
  const { stops } = (await fetchTour())?.tour ?? TOUR;
  if (n > stops.length) return false;
  // Same rule as getTour: stops whose work is not on show are skipped. One lookup for the stops' codes; as in
  // ./sources.ts, the database wins and the catalog answers for codes it does not have.
  const inDatabase = await publishedStatuses(stops.map((s) => s.code)).catch((error: unknown) => {
    console.error("[artworks] tour steps answered from catalog.json:", error instanceof Error ? error.message : error);
    return new Map<string, PageStatus>();
  });
  const inCatalog = new Set(ARTWORKS.filter((a) => a.status === "approved").map((a) => a.code));
  const shown = (code: string) => (inDatabase.has(code) ? inDatabase.get(code) === "approved" : inCatalog.has(code));
  return stops.filter((s) => shown(s.code)).length >= n;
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

import { ARTWORKS } from "@/lib/artworks/catalog";
import { fetchNarrations, type StoredNarration } from "@/lib/artworks/narrations";
import { fetchPublished } from "@/lib/artworks/published";
import { listArtworks } from "@/lib/artworks/repository";
import type { Artwork, PublicArtwork, ThemeId } from "@/lib/artworks/schema";

/** A work on /admin/narration's list (P3.7): what it is, and what commentary it has now. */
export type NarrationWork = {
  code: string;
  title: string;
  artist: string;
  theme: ThemeId;
  thumbUrl: string;
  source: "catalog" | "student";
  /** What a visitor gets: a recording, the text read aloud by the browser, or nothing. */
  has: "audio" | "text" | "none";
  /** Whether an admin set it here, rather than it being the work's own. */
  custom: boolean;
};

/** A commentary as the editor holds it: every text present, "" for none. */
export type NarrationFields = { narration: string; narrationEn: string; audioPath: string; audioUrl: string };

export type NarrationEditor = {
  work: NarrationWork;
  /** What the work has now: the stored commentary, or its own. */
  current: NarrationFields;
  /** When the stored commentary was saved (the next save's base); "" when the work has its own. */
  base: string;
  /** The work's own commentary, to go back to; null while it already has it. */
  own: NarrationFields | null;
};

const fields = (a: Pick<Artwork, "narration" | "narrationEn" | "audioUrl">, audioPath = ""): NarrationFields => ({
  narration: a.narration ?? "",
  narrationEn: a.narrationEn ?? "",
  audioPath,
  audioUrl: a.audioUrl ?? "",
});

/** Every work on show with its commentary, works with none first (the ones to do), then by title. */
export function narrationRows(
  works: PublicArtwork[],
  stored: Map<string, StoredNarration>,
  catalogCodes: Set<string>,
): NarrationWork[] {
  const rank = { none: 0, text: 1, audio: 2 };
  return works
    .map(
      (a): NarrationWork => ({
        code: a.code,
        title: a.title,
        artist: a.artistName,
        theme: a.theme,
        thumbUrl: a.textureUrl ?? a.imageUrl,
        source: catalogCodes.has(a.code) ? "catalog" : "student",
        has: a.audioUrl ? "audio" : a.narration ? "text" : "none",
        custom: stored.has(a.code),
      }),
    )
    .sort((a, b) => rank[a.has] - rank[b.has] || a.title.localeCompare(b.title, "vi"));
}

/**
 * What /admin/narration lists. The works come from the site's cache, which a save refreshes. Call after
 * requireAdmin().
 */
export async function loadNarrationList(): Promise<NarrationWork[]> {
  const [works, stored] = await Promise.all([listArtworks(), fetchNarrations()]);
  return narrationRows(works, stored, new Set(ARTWORKS.map((a) => a.code)));
}

/**
 * What the editor of one work starts from, or null when the work is not on show. The commentary is read fresh, never
 * from the cache, so an admin never edits an old copy. Call after requireAdmin().
 */
export async function loadNarrationEditor(code: string): Promise<NarrationEditor | null> {
  const [works, stored] = await Promise.all([listArtworks(), fetchNarrations(code)]);
  const shown = works.find((a) => a.code === code);
  if (!shown) return null;
  const inCatalog = ARTWORKS.find((a) => a.code === code);
  const [work] = narrationRows([shown], stored, new Set(inCatalog ? [code] : []));
  const saved = stored.get(code);
  if (!saved) return { work, current: fields(shown), base: "", own: null };

  // The database's copy first: an imported work (DB.6) may have been edited there since.
  const own = (await fetchPublished()).works.find((w) => w.artwork.code === code)?.artwork ?? inCatalog;
  return {
    work,
    current: fields(saved, saved.audioPath),
    base: saved.updatedAt,
    own: own ? fields(own) : fields({}),
  };
}

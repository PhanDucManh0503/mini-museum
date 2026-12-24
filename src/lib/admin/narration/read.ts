import { fetchNarrations, type StoredNarration } from "@/lib/artworks/narrations";
import { fetchPublished } from "@/lib/artworks/published";
import { listArtworks, listImportedCodes } from "@/lib/artworks/repository";
import type { Artwork, PublicArtwork } from "@/lib/artworks/schema";

/** A work on /admin/narration's list (P3.7): what it is, and what commentary it has now. */
export type NarrationWork = {
  code: string;
  title: string;
  artist: string;
  /** Its section's name. */
  section: string;
  thumbUrl: string;
  source: "catalog" | "student";
  /** What a visitor gets: a recording, the text read aloud by the browser, or nothing. */
  has: "audio" | "text" | "none";
  /** Whether an admin set it here, rather than it being the work's own. */
  custom: boolean;
};

/** A commentary as the editor holds it: every text present, "" for none. */
export type NarrationFields = {
  narration: string;
  narrationEn: string;
  /** The file an admin set, "" for none, and its link. */
  audioPath: string;
  audioUrl: string;
};

export type NarrationEditor = {
  work: NarrationWork;
  /** What the work has now: the stored commentary, or its own. */
  current: NarrationFields;
  /** The work's own recording (the student's voice, 3D.7), "" for none, and whether it plays when no file is set. */
  ownAudioUrl: string;
  keepsOwnAudio: boolean;
  /** When the stored commentary was saved (the next save's base); "" when the work has its own. */
  base: string;
  /** The work's own commentary, to go back to; null while it already has it. */
  own: NarrationFields | null;
};

const texts = (a: Pick<Artwork, "narration" | "narrationEn">) => ({
  narration: a.narration ?? "",
  narrationEn: a.narrationEn ?? "",
});

/** The editor's start for `work`: `own` is the work as the database holds it, `saved` its stored commentary if any. */
export function narrationEditor(
  work: NarrationWork,
  own: Pick<Artwork, "narration" | "narrationEn" | "audioUrl">,
  saved: StoredNarration | undefined,
): NarrationEditor {
  const ownFields: NarrationFields = { ...texts(own), audioPath: "", audioUrl: "" };
  const ownAudioUrl = own.audioUrl ?? "";
  if (!saved) return { work, current: ownFields, ownAudioUrl, keepsOwnAudio: true, base: "", own: null };
  return {
    work,
    current: { ...texts(saved), audioPath: saved.audioPath ?? "", audioUrl: saved.audioUrl ?? "" },
    ownAudioUrl,
    keepsOwnAudio: !saved.dropsOwnAudio,
    base: saved.updatedAt,
    own: ownFields,
  };
}

/** Every work on show with its commentary, works with none first (the ones to do), then by title. */
export function narrationRows(
  works: PublicArtwork[],
  stored: Map<string, StoredNarration>,
  importedCodes: Set<string>,
): NarrationWork[] {
  const rank = { none: 0, text: 1, audio: 2 };
  return works
    .map(
      (a): NarrationWork => ({
        code: a.code,
        title: a.title,
        artist: a.artistName,
        section: a.section.name.vi,
        thumbUrl: a.textureUrl ?? a.imageUrl,
        source: importedCodes.has(a.code) ? "catalog" : "student",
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
  const [works, stored, imported] = await Promise.all([listArtworks(), fetchNarrations(), listImportedCodes()]);
  return narrationRows(works, stored, new Set(imported));
}

/**
 * What the editor of one work starts from, or null when the work is not on show. The commentary is read fresh, never
 * from the cache, so an admin never edits an old copy. Call after requireAdmin().
 */
export async function loadNarrationEditor(code: string): Promise<NarrationEditor | null> {
  const [works, stored, imported] = await Promise.all([listArtworks(), fetchNarrations(code), listImportedCodes()]);
  const shown = works.find((a) => a.code === code);
  if (!shown) return null;
  const [work] = narrationRows([shown], stored, new Set(imported));
  const saved = stored.get(code);
  if (!saved) return narrationEditor(work, shown, undefined);

  // The work's own commentary, as the database holds it.
  const own = (await fetchPublished()).works.find((w) => w.artwork.code === code)?.artwork;
  return narrationEditor(work, own ?? {}, saved);
}

import { listArtworks } from "@/lib/artworks/repository";
import { ARTWORKS, TOUR } from "@/lib/artworks/catalog";
import { fetchTour } from "@/lib/artworks/tours";
import type { PublicArtwork, ThemeId, Tour } from "@/lib/artworks/schema";
import type { TourForm } from "./form";

/** A work an admin can put in the tour: what the editor shows of it. */
export type TourWork = {
  code: string;
  title: string;
  artist: string;
  theme: ThemeId;
  /** The small picture of the 3D room, enough for a list. */
  thumbUrl: string;
  /** Imported from the exhibition's Drive folder (catalog.json), or posted by a student. */
  source: "catalog" | "student";
};

export type TourEditor = {
  tour: TourForm;
  /** When the saved tour was saved (the next save's base); null while the site shows the default tour. */
  base: string | null;
  /** Every work on show, most recent first. Stops whose code is not here are no longer on show. */
  works: TourWork[];
};

/** The tour as the form holds it: every text present, "" for none. */
export function toForm(tour: Tour): TourForm {
  return {
    title: tour.title,
    intro: tour.intro ?? "",
    titleEn: tour.titleEn ?? "",
    introEn: tour.introEn ?? "",
    stops: tour.stops.map((s) => ({ code: s.code, note: s.note ?? "", noteEn: s.noteEn ?? "" })),
  };
}

export function toTourWork(a: PublicArtwork, catalogCodes: Set<string>): TourWork {
  return {
    code: a.code,
    title: a.title,
    artist: a.artistName,
    theme: a.theme,
    thumbUrl: a.textureUrl ?? a.imageUrl,
    source: catalogCodes.has(a.code) ? "catalog" : "student",
  };
}

/**
 * What /admin/tour starts from: the saved tour, or the default one in catalog.ts, and every work on show to choose
 * from. The tour is read fresh, never from the cache, so an admin never edits an old copy. Call after requireAdmin().
 */
export async function loadTourEditor(): Promise<TourEditor> {
  const [stored, works] = await Promise.all([fetchTour(), listArtworks()]);
  const catalogCodes = new Set(ARTWORKS.map((a) => a.code));
  return {
    tour: toForm(stored?.tour ?? TOUR),
    base: stored?.updatedAt ?? null,
    works: works.map((a) => toTourWork(a, catalogCodes)),
  };
}

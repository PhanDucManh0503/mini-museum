import { listArtworks, listImportedCodes } from "@/lib/artworks/repository";
import { SAMPLE_TOUR } from "@/lib/artworks/sample";
import { fetchTour } from "@/lib/artworks/tours";
import type { PublicArtwork, Tour } from "@/lib/artworks/schema";
import type { TourForm } from "./form";

/** A work an admin can put in the tour: what the editor shows of it. */
export type TourWork = {
  code: string;
  title: string;
  artist: string;
  /** Its section's name. */
  section: string;
  /** The small picture of the 3D room, enough for a list. */
  thumbUrl: string;
  /** Imported from the exhibition's Drive folder (no account), or posted by a student. */
  source: "catalog" | "student";
};

export type TourEditor = {
  tour: TourForm;
  /** When the saved tour was saved (the next save's base); null while none is saved. */
  base: string | null;
  /** Every work on show, most recent first. Stops whose code is not here are no longer on show. */
  works: TourWork[];
};

/**
 * Where /admin/tour starts when no tour is saved yet: the tour visitors see then (the sample's, ../../artworks/
 * repository.ts), keeping only the stops on show, so a first save changes nothing an admin did not change.
 */
export function unsavedTour(onShow: Set<string>): TourForm {
  const form = toForm(SAMPLE_TOUR);
  return { ...form, stops: form.stops.filter((s) => onShow.has(s.code)) };
}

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

export function toTourWork(a: PublicArtwork, importedCodes: Set<string>): TourWork {
  return {
    code: a.code,
    title: a.title,
    artist: a.artistName,
    section: a.section.name.vi,
    thumbUrl: a.textureUrl ?? a.imageUrl,
    source: importedCodes.has(a.code) ? "catalog" : "student",
  };
}

/**
 * What /admin/tour starts from: the saved tour, or unsavedTour() while none is saved, and every work on show to choose
 * from. The tour is read fresh, never from the cache, so an admin never edits an old copy. Call after requireAdmin().
 */
export async function loadTourEditor(): Promise<TourEditor> {
  const [stored, works, imported] = await Promise.all([fetchTour(), listArtworks(), listImportedCodes()]);
  const importedCodes = new Set(imported);
  return {
    tour: stored ? toForm(stored.tour) : unsavedTour(new Set(works.map((a) => a.code))),
    base: stored?.updatedAt ?? null,
    works: works.map((a) => toTourWork(a, importedCodes)),
  };
}

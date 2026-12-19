/**
 * The guided tour as admins set it on /admin/tour (P3.6), stored in the `tours` table (supabase/schema.sql). Read as
 * an anonymous visitor, like the published works. With no saved tour the site has none (./repository.ts, currentTour);
 * `npm run import:supabase` saves the sample's in a new project.
 */
import { z } from "zod";
import { anonSupabase } from "@/lib/supabase/server";
import { ArtworkCodeSchema, TourSchema, type Artwork, type Tour } from "./schema";

/** The site has one tour. */
export const MAIN_TOUR_ID = "main";

export type StoredTour = {
  tour: Tour;
  /**
   * When it was last saved, exactly as the database wrote it (microseconds). An admin saves with it as `base`, so a
   * save on top of someone else's is refused; never round it through Date, which keeps milliseconds only.
   */
  updatedAt: string;
};

const TourRowSchema = z.object({
  title: z.string(),
  intro: z.string().nullable(),
  title_en: z.string().nullable(),
  intro_en: z.string().nullable(),
  stops: z.array(
    z.object({ code: ArtworkCodeSchema, note: z.string().nullish(), note_en: z.string().nullish() }),
  ),
  updated_at: z.string(),
});

/** A row of `tours` as the site's Tour; null (and logged) when it does not fit, so the site keeps the default. */
export function readTourRow(row: unknown): StoredTour | null {
  const parsed = TourRowSchema.safeParse(row);
  if (!parsed.success) {
    console.error("[tours] saved tour left out:", parsed.error.message);
    return null;
  }
  const r = parsed.data;
  const tour = TourSchema.safeParse({
    title: r.title,
    intro: r.intro ?? undefined,
    titleEn: r.title_en ?? undefined,
    introEn: r.intro_en ?? undefined,
    stops: r.stops.map((s) => ({ code: s.code, note: s.note ?? undefined, noteEn: s.note_en ?? undefined })),
  });
  if (!tour.success) {
    console.error("[tours] saved tour left out:", tour.error.message);
    return null;
  }
  return { tour: tour.data, updatedAt: r.updated_at };
}

/**
 * The saved tour, or null when there is none to read. A failed read throws rather than answering "none": a cached
 * fallback would quietly put back the old tour for hours, while a throw keeps the last good pages.
 */
export async function fetchTour(id: string = MAIN_TOUR_ID): Promise<StoredTour | null> {
  const supabase = anonSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("tours")
    .select("title, intro, title_en, intro_en, stops, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (error && missingTable(error)) return null;
  if (error) throw new Error(`Could not read the tour: ${error.message}`);
  return data ? readTourRow(data) : null;
}

export type ResolvedStop<A extends Pick<Artwork, "code"> = Artwork> = {
  step: number;
  note?: string;
  noteEn?: string;
  artwork: A;
};

/** The tour's stops whose work is on show, numbered from 1; the others are skipped (a hidden work leaves no gap). */
export function resolveStops<A extends Pick<Artwork, "code">>(tour: Tour, works: A[]): ResolvedStop<A>[] {
  const byCode = new Map(works.map((a) => [a.code, a]));
  const stops: ResolvedStop<A>[] = [];
  for (const stop of tour.stops) {
    const artwork = byCode.get(stop.code);
    if (artwork) stops.push({ step: stops.length + 1, note: stop.note, noteEn: stop.noteEn, artwork });
  }
  return stops;
}

/** PGRST205 / 42P01: the project has not run the P3.6 part of supabase/schema.sql yet; keep the default tour. */
function missingTable(error: { code?: string }): boolean {
  if (error.code !== "PGRST205" && error.code !== "42P01") return false;
  console.warn("[tours] the tours table is missing: run supabase/schema.sql again (P3.6)");
  return true;
}

/**
 * The works in the database, as visitors see them (DB.5): those students posted (P2.4) and an admin approved (P3.3),
 * and the ones imported from catalog.json by `npm run import:supabase` (DB.6). repository.ts puts them together with
 * catalog.json, whose works still show where the import has not run (a fresh checkout, CI, a project not yet filled).
 *
 * Read as an anonymous visitor through list_public_artworks() in supabase/schema.sql, so the answer never depends on
 * who is signed in and holds nothing a visitor may not see.
 */
import { anonSupabase, supabaseConfig } from "@/lib/supabase/server";
import { toPageStatus, type PageStatus } from "./page-status";
import { publicProcessPaths } from "./process";
import { ArtworkCodeSchema, ArtworkSchema, type Artwork } from "./schema";
import { publicVoicePathFor } from "./voice";

/** The public bucket of approved pictures (supabase/schema.sql, "storage: public pictures"). */
export const PUBLIC_BUCKET = "artworks";

/** One row of list_public_artworks(). Everything but code and status is null for a hidden or removed work. */
export type PublishedRow = {
  code: string;
  status: string;
  title: string | null;
  theme: string | null;
  medium: string | null;
  fandom: string | null;
  description: string | null;
  narration: string | null;
  artist_name: string | null;
  artist_code: string | null;
  image_width: number | null;
  image_height: number | null;
  display_path: string | null;
  texture_path: string | null;
  share_path: string | null;
  approved_at: string | null;
  /** Missing before schema.sql is run again for DB.6. */
  description_en?: string | null;
  /** How many drawing-process photos play before the picture (QV.4); missing before schema.sql is run again. */
  process_steps?: number | null;
  /** The type of the student's recording (3D.7: webm, m4a, ogg), null without one; missing before schema.sql is run. */
  voice_ext?: string | null;
};

export type Published = {
  /** Approved works, with the public code of the student who drew each (null for works with no account). */
  works: { artwork: Artwork; artistCode: string | null }[];
  /** Works that were public: their old link and QR code show a notice. */
  gone: { code: string; status: "hidden" | "removed" }[];
};

/** The link of a file in the public bucket. */
export function publicImageUrl(supabaseUrl: string, path: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/${PUBLIC_BUCKET}/${path}`;
}

/** Rows as the site's artworks. A row that does not fit the schema is left out (and logged), never shown half. */
export function readPublishedRows(rows: PublishedRow[], supabaseUrl: string): Published {
  const published: Published = { works: [], gone: [] };
  for (const row of rows) {
    if (row.status === "hidden" || row.status === "removed") {
      if (ArtworkCodeSchema.safeParse(row.code).success) published.gone.push({ code: row.code, status: row.status });
      continue;
    }
    if (row.status !== "approved") continue;
    const parsed = ArtworkSchema.safeParse({
      code: row.code,
      title: row.title,
      theme: row.theme,
      medium: row.medium ?? undefined,
      fandom: row.fandom ?? undefined,
      artistName: row.artist_name,
      description: row.description ?? undefined,
      descriptionEn: row.description_en ?? undefined,
      narration: row.narration ?? undefined,
      imageUrl: row.display_path && publicImageUrl(supabaseUrl, row.display_path),
      imageWidth: row.image_width,
      imageHeight: row.image_height,
      textureUrl: row.texture_path ? publicImageUrl(supabaseUrl, row.texture_path) : undefined,
      shareImageUrl: row.share_path ? publicImageUrl(supabaseUrl, row.share_path) : undefined,
      processFrames:
        row.display_path && row.process_steps
          ? [...publicProcessPaths(row.display_path, row.process_steps), row.display_path].map((p) =>
              publicImageUrl(supabaseUrl, p),
            )
          : undefined,
      // The student's own voice (3D.7): the work page and the 3D room's guide play it, unless an admin's commentary
      // replaces it (./narrations.ts).
      audioUrl:
        row.display_path && row.voice_ext
          ? publicImageUrl(supabaseUrl, publicVoicePathFor(row.display_path, row.voice_ext))
          : undefined,
      status: "approved",
      createdAt: row.approved_at && new Date(row.approved_at).toISOString(),
    });
    if (!parsed.success) {
      console.error(`[published] work ${row.code} left out:`, parsed.error.issues[0]?.message);
      continue;
    }
    published.works.push({ artwork: parsed.data, artistCode: row.artist_code });
  }
  return published;
}

/**
 * Every published work. Empty when Supabase is not configured (CI, a fresh checkout). A failed read throws rather
 * than answering "no works": a cached empty answer would take every student's drawing off the site for hours, while
 * a throw keeps the last good pages.
 */
export async function fetchPublished(): Promise<Published> {
  const config = supabaseConfig();
  const supabase = anonSupabase();
  if (!config || !supabase) return { works: [], gone: [] };
  const { data, error } = await supabase.rpc("list_public_artworks");
  if (error && missingFunction(error)) return { works: [], gone: [] };
  if (error) throw new Error(`Could not read published works: ${error.message}`);
  return readPublishedRows((data ?? []) as PublishedRow[], config.url);
}

/**
 * What a published work's link opens now (on display, hidden or removed), or null when it has no page: one small
 * uncached lookup, for src/proxy.ts (see ./page-status.ts).
 */
export async function publishedCodeStatus(code: string): Promise<PageStatus | null> {
  if (!ArtworkCodeSchema.safeParse(code).success) return null;
  const supabase = anonSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("list_public_artworks").select("code, status").eq("code", code).limit(1);
  if (error && missingFunction(error)) return null;
  if (error) throw new Error(`Could not look up work ${code}: ${error.message}`);
  const row = Array.isArray(data) ? (data[0] as { status?: string } | undefined) : undefined;
  return toPageStatus(row?.status);
}

/**
 * What each of these codes opens now, for those the database has: one small lookup, for the tour's steps in
 * src/proxy.ts. A code it does not have is left out (a catalog work not imported yet, or no work at all).
 */
export async function publishedStatuses(codes: string[]): Promise<Map<string, PageStatus>> {
  const statuses = new Map<string, PageStatus>();
  const valid = codes.filter((c) => ArtworkCodeSchema.safeParse(c).success);
  const supabase = anonSupabase();
  if (!supabase || valid.length === 0) return statuses;
  const { data, error } = await supabase.rpc("list_public_artworks").select("code, status").in("code", valid);
  if (error && missingFunction(error)) return statuses;
  if (error) throw new Error(`Could not look up the tour's works: ${error.message}`);
  for (const r of (Array.isArray(data) ? data : []) as { code: string; status: string }[]) {
    const status = toPageStatus(r.status);
    if (status) statuses.set(r.code, status);
  }
  return statuses;
}

/**
 * PGRST202: the project has not run the P3 part of supabase/schema.sql yet. The site then shows the catalog alone,
 * as before, instead of failing every page.
 */
function missingFunction(error: { code?: string }): boolean {
  if (error.code !== "PGRST202") return false;
  console.warn("[published] list_public_artworks() is missing: run supabase/schema.sql again (P3.3)");
  return true;
}

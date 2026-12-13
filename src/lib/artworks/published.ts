/**
 * Works posted by students (P2.4) and approved by an admin (P3.3), as visitors see them: the first part of DB.5.
 * The 37 works imported from Drive stay in catalog.json until DB.6; repository.ts puts both together.
 *
 * Read as an anonymous visitor through list_public_artworks() in supabase/schema.sql, so the answer never depends on
 * who is signed in and holds nothing a visitor may not see.
 */
import { anonSupabase, supabaseConfig } from "@/lib/supabase/server";
import { publicProcessPath } from "./process";
import { ArtworkCodeSchema, ArtworkSchema, type Artwork } from "./schema";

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
  /** How many process photos were published with the pictures (QV.4); null or 0 for none. */
  process_steps: number | null;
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

/** The process photos' links, then the picture itself as the last step; undefined when there are none. */
function processFrames(row: PublishedRow, supabaseUrl: string): string[] | undefined {
  const steps = row.process_steps ?? 0;
  if (steps < 1 || !row.display_path) return undefined;
  const display = row.display_path;
  const photos = Array.from({ length: steps }, (_, i) =>
    publicImageUrl(supabaseUrl, publicProcessPath(display, i + 1)),
  );
  return [...photos, publicImageUrl(supabaseUrl, display)];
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
      narration: row.narration ?? undefined,
      imageUrl: row.display_path && publicImageUrl(supabaseUrl, row.display_path),
      imageWidth: row.image_width,
      imageHeight: row.image_height,
      textureUrl: row.texture_path ? publicImageUrl(supabaseUrl, row.texture_path) : undefined,
      shareImageUrl: row.share_path ? publicImageUrl(supabaseUrl, row.share_path) : undefined,
      processFrames: processFrames(row, supabaseUrl),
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

/** Whether a code has a public page among the published works: one small lookup, for src/proxy.ts. */
export async function publishedCodeExists(code: string): Promise<boolean> {
  if (!ArtworkCodeSchema.safeParse(code).success) return false;
  const supabase = anonSupabase();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("list_public_artworks").select("code").eq("code", code).limit(1);
  if (error && missingFunction(error)) return false;
  if (error) throw new Error(`Could not look up work ${code}: ${error.message}`);
  return Array.isArray(data) && data.length > 0;
}

/** Which of these codes are approved published works: one small lookup, for the tour's steps in src/proxy.ts. */
export async function approvedPublishedCodes(codes: string[]): Promise<Set<string>> {
  const valid = codes.filter((c) => ArtworkCodeSchema.safeParse(c).success);
  const supabase = anonSupabase();
  if (!supabase || valid.length === 0) return new Set();
  const { data, error } = await supabase
    .rpc("list_public_artworks")
    .select("code")
    .eq("status", "approved")
    .in("code", valid);
  if (error && missingFunction(error)) return new Set();
  if (error) throw new Error(`Could not look up the tour's works: ${error.message}`);
  return new Set((Array.isArray(data) ? data : []).map((r: { code: string }) => r.code));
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

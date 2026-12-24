import type { SupabaseClient } from "@supabase/supabase-js";
import { publicImageUrl } from "@/lib/artworks/published";
import type { MediumId } from "@/lib/artworks/mediums";
import type { ThemeId } from "@/lib/artworks/schema";
import { serverSupabase, supabaseConfig } from "@/lib/supabase/server";
import { loadNotes, type AiNote } from "../review/ai";

/**
 * Edits of works on show waiting for an admin (P2.11), the second list on /admin, read as the signed-in admin through
 * admin_list_edits() (supabase/schema.sql), which refuses anyone else. Call after requireAdmin().
 */

export type EditDetails = {
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
};

export type EditItem = {
  artworkId: string;
  code: string;
  /** Names the edit for the decision: passed back as the database gave it. */
  submittedAt: string;
  artist: { displayName: string; publicCode: string } | null;
  /** The version on show. */
  current: EditDetails & { imageUrl: string | null; width: number | null; height: number | null };
  /** The student's edit. */
  proposed: EditDetails;
  /** The edit's new picture, through a link that works for 10 minutes; absent when the edit keeps the picture. */
  newPicture: { url: string | null; width: number; height: number } | null;
  /** The AI's kept look at the new picture (P4.3), if it has looked at this one. */
  aiNote: AiNote | null;
};

type Row = {
  artwork_id: string;
  code: string;
  submitted_at: string;
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  original_path: string | null;
  image_width: number | null;
  image_height: number | null;
  current_title: string;
  current_theme: ThemeId;
  current_medium: MediumId | null;
  current_fandom: string | null;
  current_description: string | null;
  current_display_path: string | null;
  current_width: number | null;
  current_height: number | null;
  artist_name: string | null;
  artist_code: string | null;
};

const LINK_SECONDS = 600;

async function listEdits(supabase: Pick<SupabaseClient, "rpc">): Promise<Row[] | null> {
  const { data, error } = await supabase.rpc("admin_list_edits");
  // Before schema.sql is run again the function is missing: no list, and the rest of the page works.
  if (error) {
    console.error("[edits] waiting edits unreadable", error.message);
    return null;
  }
  return (data ?? []) as Row[];
}

/** How many edits wait and since when, for "Việc cần làm"; null when they could not be read. */
export async function readWaitingEdits(
  supabase: Pick<SupabaseClient, "rpc"> | null,
): Promise<{ count: number; oldest: string | null } | null> {
  if (!supabase) return null;
  const rows = await listEdits(supabase);
  return rows && { count: rows.length, oldest: rows[0]?.submitted_at ?? null };
}

/** Edits waiting for an admin, oldest first, each beside the version on show; null when they could not be read. */
export async function loadEditQueue(): Promise<EditItem[] | null> {
  const supabase = await serverSupabase();
  const config = supabaseConfig();
  if (!supabase || !config) return [];
  const rows = await listEdits(supabase);
  if (!rows) return null;
  const paths = rows.flatMap((r) => (r.original_path ? [r.original_path] : []));
  const links = new Map<string, string>();
  if (paths.length > 0) {
    const { data, error } = await supabase.storage.from("originals").createSignedUrls(paths, LINK_SECONDS);
    if (error) console.error("[edits] picture links failed", error.message);
    for (const l of data ?? []) if (l.path && l.signedUrl && !l.error) links.set(l.path, l.signedUrl);
  }
  const notes = await loadNotes(
    supabase,
    rows.flatMap((r) => (r.original_path ? [{ id: r.artwork_id, originalPath: r.original_path }] : [])),
  );

  return rows.map((r) => ({
    artworkId: r.artwork_id,
    code: r.code,
    submittedAt: r.submitted_at,
    artist: r.artist_name && r.artist_code ? { displayName: r.artist_name, publicCode: r.artist_code } : null,
    current: {
      title: r.current_title,
      theme: r.current_theme,
      medium: r.current_medium,
      fandom: r.current_fandom,
      description: r.current_description,
      imageUrl: r.current_display_path ? publicImageUrl(config.url, r.current_display_path) : null,
      width: r.current_width,
      height: r.current_height,
    },
    proposed: { title: r.title, theme: r.theme, medium: r.medium, fandom: r.fandom, description: r.description },
    newPicture:
      r.original_path && r.image_width && r.image_height
        ? { url: links.get(r.original_path) ?? null, width: r.image_width, height: r.image_height }
        : null,
    aiNote: notes.get(r.artwork_id) ?? null,
  }));
}

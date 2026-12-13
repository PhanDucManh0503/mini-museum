import type { SupabaseClient } from "@supabase/supabase-js";
import { serverSupabase } from "@/lib/supabase/server";
import { loadNotes, type AiNote } from "./ai-review";
import type { MediumId, ThemeId } from "@/lib/artworks/schema";

/**
 * What /admin shows (P3.2, P3.3), read as the signed-in admin: the database lets admins read every profile and work
 * ("admins read" policies in supabase/schema.sql) and anyone else only their own, so these answer nothing useful to
 * a student even if called by mistake. Call after requireAdmin().
 */

export type Overview = {
  accounts: number;
  accountsWaiting: number;
  worksWaiting: number;
  worksChangesRequested: number;
  worksApproved: number;
};

export type QueueItem = {
  id: string;
  code: string;
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  width: number | null;
  height: number | null;
  submittedAt: string;
  artist: { displayName: string; publicCode: string } | null;
  /** A link to the original that works for 10 minutes; null if it could not be made. */
  imageUrl: string | null;
  /** The AI's kept look at this picture (P4.3), if it has had one. */
  aiNote: AiNote | null;
};

/** How long the queue's picture links work. The originals stay private: a link is made for each page load. */
const LINK_SECONDS = 600;
/** The oldest first; more than this at once is unlikely for one school, and the next ones show after a decision. */
const QUEUE_SIZE = 30;

export async function loadOverview(): Promise<Overview | null> {
  const supabase = await serverSupabase();
  if (!supabase) return null;
  const [accounts, accountsWaiting, worksWaiting, worksChangesRequested, worksApproved] = await Promise.all([
    count(supabase, "profiles"),
    count(supabase, "profiles", { status: "pending" }),
    count(supabase, "artworks", { status: "pending" }, true),
    count(supabase, "artworks", { status: "changes_requested" }),
    count(supabase, "artworks", { status: "approved" }),
  ]);
  return { accounts, accountsWaiting, worksWaiting, worksChangesRequested, worksApproved };
}

async function count(
  supabase: SupabaseClient,
  table: "profiles" | "artworks",
  match: Record<string, string> = {},
  uploaded = false,
): Promise<number> {
  let query = supabase.from(table).select("*", { count: "exact", head: true }).match(match);
  // A work counts as sent only once its picture is in (the others are abandoned drafts, DB.9).
  if (uploaded) query = query.not("original_path", "is", null);
  const { count: n, error } = await query;
  if (error) throw new Error(`Could not count ${table}: ${error.message}`);
  return n ?? 0;
}

type QueueRow = {
  id: string;
  code: string;
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  original_path: string;
  image_width: number | null;
  image_height: number | null;
  submitted_at: string;
  owner: { display_name: string; public_code: string } | null;
};

/** Works waiting for review, oldest first, each with a short-lived link to its original. */
export async function loadQueue(): Promise<QueueItem[]> {
  const supabase = await serverSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("artworks")
    .select(
      "id, code, title, theme, medium, fandom, description, original_path, image_width, image_height, submitted_at, " +
        "owner:profiles!owner_id(display_name, public_code)",
    )
    .eq("status", "pending")
    .not("original_path", "is", null)
    .order("submitted_at", { ascending: true })
    .limit(QUEUE_SIZE)
    .overrideTypes<QueueRow[], { merge: false }>();
  if (error) throw new Error(`Could not read the review queue: ${error.message}`);
  const rows = data ?? [];
  if (rows.length === 0) return [];

  const { data: links, error: linkError } = await supabase.storage
    .from("originals")
    .createSignedUrls(
      rows.map((r) => r.original_path),
      LINK_SECONDS,
    );
  if (linkError) console.error("[queue] picture links failed", linkError.message);
  const linkOf = new Map((links ?? []).filter((l) => !l.error && l.path).map((l) => [l.path, l.signedUrl]));
  const notes = await loadNotes(
    supabase,
    rows.map((r) => ({ id: r.id, originalPath: r.original_path })),
  );

  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    title: r.title,
    theme: r.theme,
    medium: r.medium,
    fandom: r.fandom,
    description: r.description,
    width: r.image_width,
    height: r.image_height,
    submittedAt: r.submitted_at,
    artist: r.owner ? { displayName: r.owner.display_name, publicCode: r.owner.public_code } : null,
    imageUrl: linkOf.get(r.original_path) ?? null,
    aiNote: notes.get(r.id) ?? null,
  }));
}

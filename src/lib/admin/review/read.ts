import { readPageOf, type PageSize } from "@/lib/admin/paging";
import { serverSupabase } from "@/lib/supabase/server";
import { loadNotes, type AiNote } from "./ai";
import { processPaths } from "@/lib/artworks/process";
import type { MediumId } from "@/lib/artworks/mediums";
import type { ThemeId } from "@/lib/artworks/schema";

/**
 * The review queue on /admin (P3.3), read as the signed-in admin: the database lets admins read every profile and
 * work ("admins read" policies in supabase/schema.sql) and anyone else only their own, so this answers nothing useful
 * to a student even if called by mistake. Call after requireAdmin(). The counts above it come from admin_stats().
 */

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
  /** The work's edited_at, as the database gave it: sent back with the decision (review_artwork()). */
  seen: string;
  artist: { displayName: string; publicCode: string } | null;
  /** The student's account is locked: approved, the work still stays off show until the account is unlocked. */
  ownerLocked: boolean;
  /** A link to the original that works for 10 minutes; null if it could not be made. */
  imageUrl: string | null;
  /**
   * The drawing-process photos the student sent (QV.5), in order, aligned onto the picture: links that work for 10
   * minutes, the evidence that the student drew it. Empty if there are none, or if any link could not be made.
   */
  processUrls: string[];
  /** The student's own recording about the work (3D.7), behind a 10-minute link; null without one. */
  voiceUrl: string | null;
  /** The AI's kept look at this picture (P4.3), if it has had one. */
  aiNote: AiNote | null;
};

/** How long the queue's picture links work. The originals stay private: a link is made for each page load. */
const LINK_SECONDS = 600;
/** Works per page of the queue, oldest first; each card is tall (picture, process, AI note). */
export const QUEUE_PAGE_SIZE: PageSize = 10;

type QueueRow = {
  id: string;
  code: string;
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  original_path: string;
  process_steps: number;
  audio_path: string | null;
  image_width: number | null;
  image_height: number | null;
  submitted_at: string;
  edited_at: string;
  owner: { display_name: string; public_code: string; status: string } | null;
};

/**
 * One page of the works waiting for review, oldest first, each with a short-lived link to its original; `page` is the
 * page it holds, the last one when a later one was asked for.
 */
export async function loadQueue(
  page = 1,
  size: PageSize = QUEUE_PAGE_SIZE,
): Promise<{ items: QueueItem[]; total: number; page: number }> {
  const supabase = await serverSupabase();
  if (!supabase) return { items: [], total: 0, page: 1 };
  const { data, error, count, page: shown } = await readPageOf<QueueRow>(page, size, (from, to) =>
    supabase
      .from("artworks")
      .select(
        "id, code, title, theme, medium, fandom, description, original_path, process_steps, audio_path, image_width, " +
          "image_height, submitted_at, edited_at, " +
          "owner:profiles!owner_id(display_name, public_code, status)",
        { count: "exact" },
      )
      .eq("status", "pending")
      .not("original_path", "is", null)
      .order("submitted_at", { ascending: true })
      .range(from, to)
      .overrideTypes<QueueRow[], { merge: false }>(),
  );
  if (error) throw new Error(`Could not read the review queue: ${error.message}`);
  const rows = data ?? [];
  const total = count ?? rows.length;
  if (rows.length === 0) return { items: [], total, page: shown };

  const steps = new Map(rows.map((r) => [r.id, processPaths(r.original_path, r.process_steps)]));
  const { data: links, error: linkError } = await supabase.storage
    .from("originals")
    .createSignedUrls(
      rows.flatMap((r) => [r.original_path, ...steps.get(r.id)!, ...(r.audio_path ? [r.audio_path] : [])]),
      LINK_SECONDS,
    );
  if (linkError) console.error("[queue] picture links failed", linkError.message);
  const linkOf = new Map((links ?? []).filter((l) => !l.error && l.path).map((l) => [l.path, l.signedUrl]));
  const notes = await loadNotes(
    supabase,
    rows.map((r) => ({ id: r.id, originalPath: r.original_path })),
  );

  const items = rows.map((r) => ({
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
    seen: r.edited_at,
    artist: r.owner ? { displayName: r.owner.display_name, publicCode: r.owner.public_code } : null,
    ownerLocked: r.owner?.status === "locked",
    imageUrl: linkOf.get(r.original_path) ?? null,
    processUrls: allOrNone(steps.get(r.id)!.map((path) => linkOf.get(path))),
    voiceUrl: r.audio_path ? (linkOf.get(r.audio_path) ?? null) : null,
    aiNote: notes.get(r.id) ?? null,
  }));
  return { items, total, page: shown };
}

/** Every step or none: a process with a step missing would mislead more than no process at all. */
function allOrNone(links: (string | null | undefined)[]): string[] {
  return links.every((l): l is string => !!l) ? links : [];
}

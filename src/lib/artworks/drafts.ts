import type { SupabaseClient } from "@supabase/supabase-js";
import { listFiles } from "@/lib/supabase/storage";

/**
 * DB.9: posting a drawing writes its row before the picture is uploaded (P2.4, src/lib/artworks/actions.ts). A student
 * who closes the tab half-way leaves a row with no `original_path`, and maybe a file that was never checked. Such
 * drafts are never shown or counted, and a later attempt of the student may take one over (its created_at then moves to
 * now); this removes those still there a day later, with whatever file they hold. Run daily by the Vercel cron
 * (vercel.json → /api/clean-drafts).
 *
 * A day is safe: the signed upload link of a draft works for 2 hours only, so nothing can still be arriving.
 */
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Per run; anything left goes the next day. */
const BATCH = 200;

export type CleanResult = { removed: number } | { error: string };

export async function cleanAbandonedDrafts(
  secret: Pick<SupabaseClient, "from" | "storage">,
  now: Date,
): Promise<CleanResult> {
  const before = new Date(now.getTime() - DRAFT_MAX_AGE_MS).toISOString();
  const { data, error } = await secret
    .from("artworks")
    .select("id, owner_id")
    .is("original_path", null)
    .lt("created_at", before)
    .limit(BATCH)
    .overrideTypes<{ id: string; owner_id: string | null }[], { merge: false }>();
  if (error) return { error: `find drafts: ${error.message}` };
  const drafts = data ?? [];
  if (drafts.length === 0) return { removed: 0 };

  // Files first: a row without its files is harmless, files without a row would never be found again.
  for (const draft of drafts) {
    if (!draft.owner_id) continue;
    const listed = await listFiles(secret, "originals", `${draft.owner_id}/${draft.id}`);
    if ("error" in listed) return { error: `list files: ${listed.error.message}` };
    if (listed.files.length === 0) continue;
    const { error: removeError } = await secret.storage.from("originals").remove(listed.files);
    if (removeError) return { error: `remove files: ${removeError.message}` };
  }

  // The same conditions again, so a row that changed meanwhile is left alone.
  const { error: deleteError, count } = await secret
    .from("artworks")
    .delete({ count: "exact" })
    .in(
      "id",
      drafts.map((d) => d.id),
    )
    .is("original_path", null)
    .lt("created_at", before);
  if (deleteError) return { error: `delete drafts: ${deleteError.message}` };
  return { removed: count ?? 0 };
}

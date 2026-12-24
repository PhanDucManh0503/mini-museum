import type { SupabaseClient } from "@supabase/supabase-js";
import { readAll } from "@/lib/supabase/read-all";
import { isEditUpload } from "./editing";

/**
 * Files of edits that were never finished (P2.6, P2.11). An edit's picture, process photos and recording are uploaded
 * under names of their own before anything is saved (src/lib/artworks/editing.ts); a student who closes the tab or
 * loses the network in between leaves them behind, and nothing points at them. Run daily by the Vercel cron
 * (/api/clean-drafts).
 *
 * Only names an edit's upload gets, a day old (an upload link works for 2 hours and the form saves right after), and
 * not the picture of the work or of its waiting edit: that is read after the listing, so a picture taken into use
 * meanwhile is seen.
 */
export const UPLOAD_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Works looked at per run, a folder each; with more works, each day takes the next part. */
export const WORKS_PER_RUN = 300;
const CONCURRENCY = 5;
const BUCKET = "originals";
const DAY_MS = 24 * 60 * 60 * 1000;

type Secret = Pick<SupabaseClient, "from" | "storage">;
type Work = { id: string; owner_id: string };

export async function cleanUnfinishedEdits(secret: Secret, now: Date): Promise<{ removed: number } | { error: string }> {
  const { data: works, error } = await readAll<Work>((from, to) =>
    secret
      .from("artworks")
      .select("id, owner_id")
      .not("owner_id", "is", null)
      .not("original_path", "is", null)
      .neq("status", "removed")
      .order("id")
      .range(from, to)
      .overrideTypes<Work[], { merge: false }>(),
  );
  if (error) return { error: `find works: ${error.message}` };
  const parts = Math.max(1, Math.ceil((works ?? []).length / WORKS_PER_RUN));
  const part = Math.floor(now.getTime() / DAY_MS) % parts;
  const today = (works ?? []).slice(part * WORKS_PER_RUN, (part + 1) * WORKS_PER_RUN);

  let removed = 0;
  let problem: string | null = null;
  for (let i = 0; i < today.length; i += CONCURRENCY) {
    const results = await Promise.all(today.slice(i, i + CONCURRENCY).map((work) => cleanWork(secret, work, now)));
    for (const result of results) {
      if ("error" in result) problem ??= result.error;
      else removed += result.removed;
    }
  }
  return problem ? { error: problem } : { removed };
}

async function cleanWork(secret: Secret, work: Work, now: Date): Promise<{ removed: number } | { error: string }> {
  const folder = `${work.owner_id}/${work.id}`;
  const bucket = secret.storage.from(BUCKET);
  const { data: files, error } = await bucket.list(folder, { limit: 1000 });
  if (error) return { error: `list files: ${error.message}` };
  const old = (files ?? [])
    .filter((f) => f.id !== null && isEditUpload(f.name))
    .filter((f) => f.created_at && now.getTime() - Date.parse(f.created_at) > UPLOAD_MAX_AGE_MS)
    .map((f) => `${folder}/${f.name}`);
  if (old.length === 0) return { removed: 0 };

  const [row, edit] = await Promise.all([
    secret.from("artworks").select("original_path, audio_path").eq("id", work.id).maybeSingle(),
    secret.from("artwork_edits").select("original_path").eq("artwork_id", work.id).maybeSingle(),
  ]);
  const failed = row.error ?? edit.error;
  if (failed) return { error: `read what is in use: ${failed.message}` };
  const used = [row.data?.original_path, row.data?.audio_path, edit.data?.original_path];
  const unused = old.filter((path) => !used.includes(path));
  if (!row.data || unused.length === 0) return { removed: 0 };
  const { error: removeError } = await bucket.remove(unused);
  return removeError ? { error: `remove files: ${removeError.message}` } : { removed: unused.length };
}

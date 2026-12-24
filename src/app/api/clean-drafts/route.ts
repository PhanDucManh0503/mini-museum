import { cleanAbandonedDrafts } from "@/lib/artworks/drafts";
import { sweepRemovedWorks } from "@/lib/artworks/removed-files";
import { cleanUnfinishedEdits } from "@/lib/artworks/unfinished-edits";
import { isCronRequest } from "@/lib/supabase/keep-alive";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * GET /api/clean-drafts: run daily by the Vercel cron in vercel.json to remove abandoned drafts (DB.9), the files
 * removed works may still have (src/lib/artworks/removed-files.ts) and those of edits never finished
 * (src/lib/artworks/unfinished-edits.ts).
 */
export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const secret = adminSupabase();
  if (!secret) return Response.json({ skipped: "secret_key_not_set" });
  const now = new Date();
  // Each runs whatever happens to the others.
  const drafts = await cleanAbandonedDrafts(secret, now);
  const works = await sweepRemovedWorks(secret, now);
  const edits = await cleanUnfinishedEdits(secret, now);
  if ("error" in drafts) console.error(JSON.stringify({ cleanDrafts: "failed", error: drafts.error }));
  if ("error" in works) console.error(JSON.stringify({ sweepRemovedWorks: "failed", error: works.error }));
  if ("error" in edits) console.error(JSON.stringify({ cleanUnfinishedEdits: "failed", error: edits.error }));
  if ("error" in drafts || "error" in works || "error" in edits) {
    return Response.json({ error: "cleanup_failed" }, { status: 502 });
  }
  return Response.json({ ok: true, removed: drafts.removed, sweptWorks: works.swept, editUploads: edits.removed });
}

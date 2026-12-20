import { revalidateTag } from "next/cache";
import { refreshSimilarWorks } from "@/lib/ai";
import { ARTWORKS_CACHE_TAG } from "@/lib/artworks/repository";
import { isCronRequest, touchDatabase } from "@/lib/supabase/keep-alive";
import { anonSupabase } from "@/lib/supabase/server";

/**
 * GET /api/keep-alive: run daily by the Vercel cron in vercel.json so the Supabase project never pauses (DB.8). It
 * also catches up on embeddings for similar works (P4.8) that failed when a work was approved or changed.
 */
export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = anonSupabase();
  if (!supabase) return Response.json({ skipped: "supabase_not_configured" });
  const error = await touchDatabase(supabase);
  if (error) {
    console.error(JSON.stringify({ keepAlive: "failed", error }));
    return Response.json({ error: "database_unreachable" }, { status: 502 });
  }
  const embedded = await refreshSimilarWorks();
  if (embedded > 0) revalidateTag(ARTWORKS_CACHE_TAG, { expire: 0 });
  return Response.json({ ok: true, embedded });
}

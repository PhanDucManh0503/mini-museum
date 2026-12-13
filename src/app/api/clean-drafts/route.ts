import { cleanAbandonedDrafts } from "@/lib/artworks/drafts";
import { isCronRequest } from "@/lib/supabase/keep-alive";
import { adminSupabase } from "@/lib/supabase/admin";

/** GET /api/clean-drafts: run daily by the Vercel cron in vercel.json to remove abandoned drafts (DB.9). */
export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const secret = adminSupabase();
  if (!secret) return Response.json({ skipped: "secret_key_not_set" });
  const result = await cleanAbandonedDrafts(secret, new Date());
  if ("error" in result) {
    console.error(JSON.stringify({ cleanDrafts: "failed", error: result.error }));
    return Response.json({ error: "cleanup_failed" }, { status: 502 });
  }
  return Response.json({ ok: true, removed: result.removed });
}

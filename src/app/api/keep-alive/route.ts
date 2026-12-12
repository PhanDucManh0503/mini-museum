import { isCronRequest, touchDatabase } from "@/lib/supabase/keep-alive";
import { anonSupabase } from "@/lib/supabase/server";

/** GET /api/keep-alive: run daily by the Vercel cron in vercel.json so the Supabase project never pauses (DB.8). */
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
  return Response.json({ ok: true });
}

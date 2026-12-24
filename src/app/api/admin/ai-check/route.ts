import { z } from "zod";
import { currentAdmin } from "@/lib/admin/access";
import { runReviewCheck, type ReviewCheckResult } from "@/lib/admin/review/ai";
import { aiProvider, checkForReview } from "@/lib/ai";
import { listMediums, listSections } from "@/lib/artworks/repository";
import { serverSupabase } from "@/lib/supabase/server";

const BodySchema = z.object({ artworkId: z.uuid() });

/** One look per work at a time: a second request for the same work (two tabs, a reload) waits for the first. */
const running = new Map<string, Promise<ReviewCheckResult>>();

/**
 * POST /api/admin/ai-check {artworkId}: the AI looks at one work waiting for review (P4.3), or at the new picture of a
 * waiting edit of one on show (P2.11), and the answer is kept. Called by /admin for those it has no answer for. A route rather than a Server Action: Server Actions from
 * one page run one at a time, so the admin's own decisions would wait behind the AI.
 */
export async function POST(request: Request) {
  // JSON only: a form on another site cannot send it without the browser asking first (and the session cookie is
  // not sent cross-site anyway).
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "json_only" }, { status: 415 });
  }
  if (!(await currentAdmin({ onExpired: "refuse" }))) return Response.json({ error: "not_found" }, { status: 404 });
  if (!aiProvider()) return Response.json({ error: "ai_off" }, { status: 503 });
  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const supabase = await serverSupabase();
  if (!supabase) return Response.json({ error: "supabase_not_configured" }, { status: 503 });

  const id = body.data.artworkId;
  let run = running.get(id);
  if (!run) {
    // Put in the map before anything is awaited, or two requests at once would both ask the AI.
    run = (async () => {
      const [sections, mediums] = await Promise.all([listSections(), listMediums()]);
      return runReviewCheck(supabase, id, (key, input) => checkForReview(key, { ...input, sections, mediums }));
    })().finally(() => running.delete(id));
    running.set(id, run);
  }
  const result = await run;
  if (result.ok) return Response.json({ note: result.note });
  return Response.json({ error: result.reason }, { status: result.reason === "stale" ? 409 : 502 });
}

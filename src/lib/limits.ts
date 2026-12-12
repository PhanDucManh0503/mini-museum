import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Limits against spam and mistakes (P2.9). For now posting drawings (P2.4); reports (P2.8) will add theirs here.
 * Counted in the database, not in memory: Vercel runs many short-lived copies of the server.
 */

export const SUBMISSIONS_PER_DAY = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export type LimitResult = { ok: true } | { ok: false; message: string };

/**
 * May this account post another drawing? Counts works whose picture arrived in the last 24 hours (a rolling day,
 * not since midnight). An abandoned draft, with no picture yet, does not count.
 */
export async function checkSubmissionLimit(userId: string, now = new Date()): Promise<LimitResult> {
  const admin = adminSupabase();
  if (!admin) throw new Error("SUPABASE_SECRET_KEY is not set");
  const { count, error } = await admin
    .from("artworks")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", userId)
    .gte("submitted_at", new Date(now.getTime() - DAY_MS).toISOString());
  if (error) throw new Error(`Could not count submissions: ${error.message}`);
  return (count ?? 0) < SUBMISSIONS_PER_DAY
    ? { ok: true }
    : { ok: false, message: `Mỗi ngày em đăng được tối đa ${SUBMISSIONS_PER_DAY} tranh. Em quay lại vào ngày mai nhé.` };
}

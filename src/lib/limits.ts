import "server-only";
import { createHash } from "node:crypto";
import { CallLimiter } from "@/lib/ai/limits";
import { fetchSiteSettings } from "@/lib/settings/read";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Limits against spam and mistakes (P2.9): posting drawings (P2.4) and sending reports (P2.8).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type LimitResult = { ok: true } | { ok: false; message: string };

/** How many works one student may send in a day: the admins' setting (/admin/settings, P3.14). */
function submissionLimitMessage(perDay: number): string {
  return `Mỗi ngày em đăng được tối đa ${perDay} tranh. Em quay lại vào ngày mai nhé.`;
}

/**
 * May this account post another drawing? Counts works whose picture arrived in the last 24 hours (a rolling day,
 * not since midnight) against the admins' daily limit, read fresh. An abandoned draft, with no picture yet, does not
 * count.
 */
export async function checkSubmissionLimit(userId: string, now = new Date()): Promise<LimitResult> {
  const admin = adminSupabase();
  if (!admin) throw new Error("SUPABASE_SECRET_KEY is not set");
  const { submissionsPerDay } = await fetchSiteSettings();
  const { count, error } = await admin
    .from("artworks")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", userId)
    .gte("submitted_at", new Date(now.getTime() - DAY_MS).toISOString());
  if (error) throw new Error(`Could not count submissions: ${error.message}`);
  if ((count ?? 0) < submissionsPerDay) return { ok: true };
  return { ok: false, message: submissionLimitMessage(submissionsPerDay) };
}

// ─── Reports (P2.8) ──────────────────────────────────────────────────────────────────────────────────────────
// Visitors report without an account, and nothing about them is stored, so this limit cannot be counted in the
// database. It lives in this server instance's memory, keyed by a hash of the sender's network address that is never
// written anywhere, and forgets on restart; Vercel's copies each count on their own. It only slows one browser in a
// loop, and a whole class shares its school's one address, so it allows a class's worth. The real guard is in the table: a repeated report adds one to an existing row (supabase/schema.sql,
// "reports"), so no amount of clicking makes it grow.

export const REPORTS_PER_HOUR = 60;
const reportLimiter = new CallLimiter(REPORTS_PER_HOUR, 60 * 60 * 1000);

/**
 * May this sender report again? `address` is the request's network address, or null when unknown: not counted, since
 * one count for everyone without an address would let a few reports silence all of them. (Vercel always sends it.)
 */
export function checkReportLimit(address: string | null): boolean {
  if (address === null) return true;
  return reportLimiter.take(createHash("sha256").update(address).digest("hex"));
}

// ─── Views (P3.9) ────────────────────────────────────────────────────────────────────────────────────────────
// The page asks for one view per tab, but anyone can call /api/views in a loop. Limited the same way: in memory, by
// the same kind of hash, never stored. It stops a loop, not someone set on faking numbers.

export const VIEWS_PER_HOUR = 60;
const viewLimiter = new CallLimiter(VIEWS_PER_HOUR, 60 * 60 * 1000);

/** Does this view of this work count? A class behind one address may all open the same work. */
export function checkViewLimit(address: string | null, code: string): boolean {
  if (address === null) return true;
  return viewLimiter.take(createHash("sha256").update(`${address} ${code}`).digest("hex"));
}

/** The visitor's network address, or null when unknown: the first in x-forwarded-for on Vercel. Never store it. */
export function senderAddress(headers: Pick<Headers, "get">): string | null {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

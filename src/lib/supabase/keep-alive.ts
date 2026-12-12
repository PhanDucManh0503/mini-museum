import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * DB.8: Supabase's free plan pauses a project after 7 days without use, and a paused project breaks every QR code
 * already printed. A Vercel cron (vercel.json) calls /api/keep-alive once a day, which runs one small query.
 */

/** Only Vercel's cron may call it: it sends `Authorization: Bearer <CRON_SECRET>`. Without a secret, nobody may. */
export function isCronRequest(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(authorization);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * One real query in the database: the public profile lookup (granted to anonymous visitors) with a code no
 * profile has, so it reads nothing. Returns the error message, or null when the database answered.
 */
export async function touchDatabase(supabase: Pick<SupabaseClient, "rpc">): Promise<string | null> {
  const { error } = await supabase.rpc("get_public_profile", { code: "" });
  return error ? error.message : null;
}

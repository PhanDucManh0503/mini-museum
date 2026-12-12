import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * A Supabase client with the secret key: it bypasses row level security, so it reads and writes everything.
 * Only for Server Actions that have already checked who is asking and what they may do (P2.4: posting a drawing).
 * Never pass it, or anything it returns unchecked, to the browser. Null when SUPABASE_SECRET_KEY is not set.
 */
export function adminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

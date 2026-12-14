import { createBrowserClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

/**
 * The Supabase client for the browser, made once. Null when the project's URL and publishable key are not
 * set (see .env.example): features that need it are then simply hidden.
 *
 * In the browser it reads the sign-in session the server keeps in cookies, so requests and the Realtime connection
 * carry the signed-in account: a teacher's group tour channel checks it (3D.13). Visitors without an account use the
 * publishable key alone. The server finishes Google sign-in itself, so this client never reads a session from the URL.
 * While a client component renders on the server, a plain client stands in (no cookies there, and nothing is sent).
 */
export function browserSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return (client = null);
  if (typeof window === "undefined") {
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  client = createBrowserClient(url, key, { auth: { detectSessionInUrl: false } });
  return client;
}

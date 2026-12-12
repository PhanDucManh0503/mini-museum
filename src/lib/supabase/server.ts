import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/** The project's URL and publishable key, or null when they are not set (see .env.example). */
export function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

/**
 * A Supabase client acting as the person whose session cookies came with this request. Make a new one per
 * request, never share it. Null when Supabase is not configured.
 */
export async function serverSupabase() {
  const config = supabaseConfig();
  if (!config) return null;
  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(toSet) {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components cannot set cookies. That is fine: src/proxy.ts refreshes the session before
          // any page renders, and Server Actions and Route Handlers (which can) never reach this branch.
        }
      },
    },
  });
}

/**
 * A Supabase client acting as an anonymous visitor, whoever is asking: for public data (a public profile), so the
 * answer is the same for everyone and reads no cookies. Null when Supabase is not configured.
 */
export function anonSupabase() {
  const config = supabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } });
}

import { cache } from "react";
import { redirect } from "next/navigation";
import { serverSupabase } from "@/lib/supabase/server";

/**
 * The one place that answers "who is this?". Pages, Server Actions and Route Handlers call these instead of
 * reading cookies themselves. Each is memoised per request, so calling them from several components costs one
 * lookup.
 */

export type Profile = {
  id: string;
  displayName: string;
  role: "student" | "admin" | "super_admin";
  status: "pending" | "active" | "locked";
  /** Why the account is locked, written by a teacher. */
  statusNote: string | null;
};

/** The signed-in user's id, or null. Verified (getClaims checks the token's signature), not just read. */
export const getCurrentUserId = cache(async (): Promise<string | null> => {
  const supabase = await serverSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});

/** The signed-in user's profile, or null when signed out or not past the welcome step yet. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const id = await getCurrentUserId();
  if (!id) return null;
  const supabase = await serverSupabase();
  const { data, error } = await supabase!
    .from("profiles")
    .select("id, display_name, role, status, status_note")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not read profile: ${error.message}`);
  if (!data) return null;
  return {
    id: data.id,
    displayName: data.display_name,
    role: data.role,
    status: data.status,
    statusNote: data.status_note,
  };
});

/** For pages that need an account: sends signed-out people to /login and new ones to /welcome. */
export async function requireProfile(returnTo: string): Promise<Profile> {
  const id = await getCurrentUserId();
  if (!id) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/welcome?next=${encodeURIComponent(returnTo)}`);
  return profile;
}

/**
 * Where to go after signing in. Only paths on this site: `next` comes from the URL, and an outside address
 * here would let anyone build a sign-in link that lands people on their own page.
 */
export function safeNext(next: unknown, fallback = "/account"): string {
  if (typeof next !== "string" || !next.startsWith("/")) return fallback;
  // Parse it as the browser will: it drops tabs and newlines and reads "\" as "/", so "/\t/evil.com" and
  // "/\evil.com" both mean "//evil.com". Only a result still on this site is kept, rebuilt from its parts.
  const base = "http://same.site";
  const url = new URL(next, base);
  return url.origin === base ? url.pathname + url.search + url.hash : fallback;
}

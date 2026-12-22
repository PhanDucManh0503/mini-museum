import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin, waitsForAdmin } from "@/lib/auth/roles";
import { needsRulesConsent, rulesAcceptPath } from "@/lib/auth/rules-consent";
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
  /** In /artists/<code>. */
  publicCode: string;
  /** "<animal>:<colour>", or null for the default (src/lib/profile/fields.ts). */
  avatar: string | null;
  bio: string | null;
  /** Changes waiting for a teacher. pendingBio "" means the bio is to be removed. */
  pendingDisplayName: string | null;
  pendingBio: string | null;
  /** Asked for admin rights at the welcome step and not answered yet (P3.12): see waitsForAdmin in roles.ts. */
  wantsAdmin: boolean;
  /** The rules they accepted last (P2.2): see needsRulesConsent in rules-consent.ts. */
  rulesVersion: string;
};

/** The signed-in user's token claims, or null. Verified (getClaims checks the token's signature), not just read. */
export const getCurrentClaims = cache(async () => {
  // Supabase reads the clock (Date.now) to check the token has not expired. io() tells Next this belongs to the
  // request, not the prerendered shell; without it, dev shows "unstable value Date.now()" on public pages for anyone
  // signed in (the header reads the session on every page).
  await io();
  const supabase = await serverSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getClaims();
  return data?.claims ?? null;
});

/** The signed-in user's id, or null. */
export const getCurrentUserId = cache(async (): Promise<string | null> => (await getCurrentClaims())?.sub ?? null);

/** The signed-in user's profile, or null when signed out or not past the welcome step yet. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const id = await getCurrentUserId();
  if (!id) return null;
  const supabase = await serverSupabase();
  const { data, error } = await supabase!
    .from("profiles")
    // Every column of their own row: wants_admin (P3.12) is read only if it exists, so a deploy that lands before
    // schema.sql has run again still signs people in.
    .select("*")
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
    publicCode: data.public_code,
    avatar: data.avatar,
    bio: data.bio,
    pendingDisplayName: data.pending_display_name,
    pendingBio: data.pending_bio,
    wantsAdmin: data.wants_admin === true,
    rulesVersion: data.rules_version,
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
 * For the student's corner (/account and its tabs): requireProfile, and admins go to their own area (P3.12). A
 * teacher still waiting for admin rights has only the waiting page, /account itself. A page where they post or change
 * something (`changes`) asks first for new rules to be accepted (P2.2), then comes back.
 */
export async function requireStudentCorner(returnTo: string, { changes = false } = {}): Promise<Profile> {
  const profile = await requireProfile(returnTo);
  if (isAdmin(profile)) redirect("/admin");
  if (waitsForAdmin(profile) && returnTo !== "/account") redirect("/account");
  if (changes && needsRulesConsent(profile)) redirect(rulesAcceptPath(returnTo));
  return profile;
}

/**
 * Where to go after signing in. Only paths on this site: `next` comes from the URL, and an outside address
 * here would let anyone build a sign-in link that lands people on their own page.
 */
export function safeNext(next: unknown, fallback = "/account"): string {
  if (typeof next !== "string" || !next.startsWith("/")) return fallback;
  // Parse it as the browser will: it drops tabs and newlines and reads "\" as "/", so "/\t/evil.com" and
  // "/\evil.com" both mean "//evil.com". Only a result still on this site is kept, rebuilt from its parts. Resolving
  // "." and ".." can leave a path that itself starts with "//", which would be read as another site again.
  const base = "http://same.site";
  const url = new URL(next, base);
  return url.origin === base && !url.pathname.startsWith("//") ? url.pathname + url.search + url.hash : fallback;
}

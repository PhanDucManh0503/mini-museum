import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  ADMIN_SEEN_COOKIE,
  adminSessionEnd,
  adminPathOf,
  expiredLogin,
  lastSeen,
  sessionIdOf,
  signedInAt,
} from "@/lib/auth/admin-session";
import { getCurrentClaims, getCurrentProfile, requireProfile, type Profile } from "@/lib/auth/session";
import { isAdmin } from "@/lib/auth/roles";
import { serverSupabase } from "@/lib/supabase/server";

export { isAdmin };

/**
 * For admin pages: signs a visitor in first, and answers 404 to anyone else, so the admin area does not show that it
 * exists. An admin whose session is over never gets here: src/proxy.ts sends them to sign in first.
 */
export async function requireAdmin(returnTo: string): Promise<Profile> {
  const profile = await requireProfile(returnTo);
  if (!isAdmin(profile)) notFound();
  return profile;
}

/** Whether the signed-in admin's session is over (src/lib/auth/admin-session.ts): 2 hours unused, 8 since sign-in. */
async function sessionOver(): Promise<boolean> {
  const claims = await getCurrentClaims();
  const id = sessionIdOf(claims);
  const end = adminSessionEnd({
    signedIn: signedInAt(claims),
    seen: lastSeen((await cookies()).get(ADMIN_SEEN_COOKIE)?.value, id),
    now: Date.now(),
  });
  return end !== null;
}

/**
 * For admin Server Actions and Route Handlers: the admin calling, or null. An admin whose session is over (a page left
 * open for hours, then a button) is signed out; an action then goes to sign in again and back to the page it came
 * from, a Route Handler (`onExpired: "refuse"`) answers as to anyone else.
 */
export async function currentAdmin({ onExpired = "sign-in" }: { onExpired?: "sign-in" | "refuse" } = {}): Promise<
  Profile | null
> {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) return null;
  if (!(await sessionOver())) return profile;

  const supabase = await serverSupabase();
  await supabase?.auth.signOut({ scope: "local" });
  (await cookies()).delete(ADMIN_SEEN_COOKIE);
  if (onExpired === "refuse") return null;
  redirect(expiredLogin(adminPathOf((await headers()).get("referer"))));
}

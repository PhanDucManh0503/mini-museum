import { notFound } from "next/navigation";
import { getCurrentProfile, requireProfile, type Profile } from "@/lib/auth/session";

/**
 * Who may use /admin (P3.1): an admin or super_admin whose account is active. The same rule as is_admin() in
 * supabase/schema.sql, which the database checks again on every admin read and write, so a page or action that
 * forgot this check would still be refused there.
 */
export function isAdmin(profile: Pick<Profile, "role" | "status"> | null): boolean {
  return profile !== null && (profile.role === "admin" || profile.role === "super_admin") && profile.status === "active";
}

/**
 * For admin pages: signs a visitor in first, and answers 404 to anyone else, so the admin area does not show that it
 * exists.
 */
export async function requireAdmin(returnTo: string): Promise<Profile> {
  const profile = await requireProfile(returnTo);
  if (!isAdmin(profile)) notFound();
  return profile;
}

/** For admin Server Actions: the admin calling, or null. */
export async function currentAdmin(): Promise<Profile | null> {
  const profile = await getCurrentProfile();
  return isAdmin(profile) ? profile : null;
}

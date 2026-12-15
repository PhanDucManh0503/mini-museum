import { notFound } from "next/navigation";
import { getCurrentProfile, requireProfile, type Profile } from "@/lib/auth/session";
import { isAdmin } from "@/lib/auth/roles";

export { isAdmin };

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

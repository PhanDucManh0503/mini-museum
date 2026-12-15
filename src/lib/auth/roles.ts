import type { Profile } from "@/lib/auth/session";

type RoleAndStatus = Pick<Profile, "role" | "status">;

/**
 * Who may use /admin (P3.1): an admin or super_admin whose account is active. The same rule as is_admin() in
 * supabase/schema.sql, which the database checks again on every admin read and write. No server-only imports, so
 * src/proxy.ts can use it too.
 */
export function isAdmin(profile: RoleAndStatus | null): boolean {
  return profile !== null && (profile.role === "admin" || profile.role === "super_admin") && profile.status === "active";
}

/** Where a person lands after signing in when no page asked for them: admins at the admin home, everyone else at theirs. */
export function homeFor(profile: RoleAndStatus | null): "/admin" | "/account" {
  return isAdmin(profile) ? "/admin" : "/account";
}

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

/**
 * A teacher who asked for admin rights at the welcome step and still waits for the super admin (P3.12). They see a
 * waiting page at /account instead of the student's corner: they cannot post works, and /admin stays a 404 for them
 * like for anyone without the rights.
 */
export function waitsForAdmin(profile: (RoleAndStatus & Pick<Profile, "wantsAdmin">) | null): boolean {
  return profile !== null && profile.role === "student" && profile.status === "pending" && profile.wantsAdmin;
}

/** Where a person lands after signing in when no page asked for them: admins at the admin home, everyone else at theirs. */
export function homeFor(profile: RoleAndStatus | null): "/admin" | "/account" {
  return isAdmin(profile) ? "/admin" : "/account";
}

/**
 * Where to go after signing in: the page that asked (`asked`, already checked by safeNext), or the person's home when
 * none did. A page of the admin area asked by someone without the rights would be a 404, so they go home instead.
 */
export function landingFor(profile: RoleAndStatus | null, asked: string): string {
  if (!asked || (/^\/admin(?:[/?#]|$)/.test(asked) && !isAdmin(profile))) return homeFor(profile);
  return asked;
}

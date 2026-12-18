/**
 * An admin can delete an account while its owner is still signed in: the session token stays valid for up to an hour,
 * so the person is sent to /welcome, where saving the profile can never work. These errors mean the account no longer
 * exists, and the only way out is to sign out and sign in again (which creates a new account).
 */
export function accountGone(error: { code?: string } | null | undefined): boolean {
  if (!error) return false;
  // Supabase Auth, asked about a token whose user was deleted.
  if (error.code === "user_not_found") return true;
  // Postgres foreign key violation: the profile points at an auth user that is no longer there.
  return error.code === "23503";
}

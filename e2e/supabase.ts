import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect } from "@playwright/test";
import { RULES_VERSION } from "../src/lib/auth/rules";

// Accounts for the flows that need a real sign-in (needsSupabase in e2e/flows.json). Only ever against the local
// Supabase that CI's "Posting and reviewing with Supabase" job starts (E2E_SUPABASE=1): never the hosted project.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secret = process.env.SUPABASE_SECRET_KEY!;

/** A client with the publishable key alone, as a visitor's browser without an account has. */
export function visitorClient(): SupabaseClient {
  return createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** The secret-key client: sets up what a test needs and reads back what the site wrote. */
export function secretClient(): SupabaseClient {
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * A new account, confirmed unless `status` says otherwise (D5), signed in: its profile id and the session cookies the
 * site would set after Google sign-in, for `context.addCookies`.
 */
export async function signedInAccount(
  db: SupabaseClient,
  baseURL: string,
  {
    role = "student",
    status = "active",
    displayName = "Bạn Thử",
    withProfile = true,
  }: {
    role?: "student" | "admin" | "super_admin";
    status?: "pending" | "active";
    displayName?: string;
    /** false: signed in with Google but not past /welcome yet, so the test goes through the welcome step itself. */
    withProfile?: boolean;
  } = {},
) {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = `pw-${crypto.randomUUID()}`;
  const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const id = created.data.user.id;
  // As /welcome makes it (pending), then confirmed by a teacher; an admin is a confirmed account given the role (D5).
  if (withProfile) {
    const profile = await db
      .from("profiles")
      .insert({ id, display_name: displayName, rules_version: RULES_VERSION, status, role });
    if (profile.error) throw profile.error;
  }

  const cookies: { name: string; value: string }[] = [];
  const session = createServerClient(url, publishable, {
    cookies: { getAll: () => cookies, setAll: (set) => void cookies.push(...set) },
  });
  const signedIn = await session.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  await expect.poll(() => cookies.length).toBeGreaterThan(0);
  return { id, cookies: cookies.map(({ name, value }) => ({ name, value, url: baseURL })) };
}

import { PROFILE_CODE } from "@/lib/profile/fields";
import { anonSupabase } from "@/lib/supabase/server";

/** What anyone may see of a student (P2.3). Nothing else about them leaves the database. */
export type PublicProfile = {
  publicCode: string;
  displayName: string;
  avatar: string | null;
  bio: string | null;
};

/**
 * The public profile behind /artists/<code>, or null when there is none: a wrong code, or an account that is not
 * confirmed (no parents' consent yet) or is locked. Asked as an anonymous visitor, through get_public_profile()
 * in supabase/schema.sql, so the answer never depends on who is signed in.
 */
export async function getPublicProfile(code: string): Promise<PublicProfile | null> {
  if (!PROFILE_CODE.test(code)) return null;
  const supabase = anonSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("get_public_profile", { code }).maybeSingle<{
    public_code: string;
    display_name: string;
    avatar: string | null;
    bio: string | null;
  }>();
  if (error) throw new Error(`Could not read public profile: ${error.message}`);
  if (!data) return null;
  return { publicCode: data.public_code, displayName: data.display_name, avatar: data.avatar, bio: data.bio };
}

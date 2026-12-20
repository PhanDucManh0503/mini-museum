import { readSettingsRow, SETTINGS_COLUMNS, type SiteSettings } from "@/lib/settings/site";
import { serverSupabase } from "@/lib/supabase/server";

export type SettingsEditor = {
  settings: SiteSettings;
  /** When the settings last changed: the next save's base. */
  base: string;
};

/**
 * What /admin/settings starts from: the settings read fresh, never from the cache, so an admin never edits an old
 * copy. Null without Supabase or when the read fails. Call after requireAdmin().
 */
export async function loadSettingsEditor(): Promise<SettingsEditor | null> {
  const supabase = await serverSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from("site_settings").select(SETTINGS_COLUMNS).maybeSingle();
  if (error) {
    console.error("[settings] read failed", error.message);
    return null;
  }
  const read = readSettingsRow(data);
  if (!read) {
    console.error("[settings] the row is missing or does not fit");
    return null;
  }
  return { settings: read.settings, base: read.updatedAt };
}

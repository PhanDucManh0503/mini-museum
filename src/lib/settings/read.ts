import { anonSupabase } from "@/lib/supabase/server";
import { DEFAULT_SETTINGS, readSettingsRow, SETTINGS_COLUMNS, type SiteSettings } from "./site";

/**
 * The site's settings read now, as an anonymous visitor (everyone may read them): for the server's checks, so turning
 * off new works or lowering the daily limit holds from the next request. The defaults without Supabase. A failed read
 * throws: the caller refuses rather than guess (a closed site must not open because a read failed).
 */
export async function fetchSiteSettings(): Promise<SiteSettings> {
  const supabase = anonSupabase();
  if (!supabase) return DEFAULT_SETTINGS;
  const { data, error } = await supabase.from("site_settings").select(SETTINGS_COLUMNS).maybeSingle();
  if (error) throw new Error(`Could not read the settings: ${error.message}`);
  const read = readSettingsRow(data);
  if (!read) throw new Error("The settings row is missing or does not fit");
  return read.settings;
}

import { anonSupabase } from "@/lib/supabase/server";

/**
 * Codes of the works on show nearest to one (P4.8), nearest first, from similar_artworks() in supabase/schema.sql.
 * Empty without Supabase, before the work has an embedding, or before schema.sql is run again: the page then shows works
 * of the same section. A failed read throws, so that "could not read" is not cached as "there are none".
 */
export async function fetchSimilarCodes(code: string, howMany: number): Promise<string[]> {
  const supabase = anonSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("similar_artworks", { work_code: code, how_many: howMany });
  if (error?.code === "PGRST202") return [];
  if (error) throw new Error(`Could not read similar works: ${error.message}`);
  return ((data ?? []) as { code: string }[]).map((r) => r.code);
}

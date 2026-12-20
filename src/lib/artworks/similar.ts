import { anonSupabase } from "@/lib/supabase/server";

/**
 * Codes of the works on show nearest to one (P4.8), nearest first, from similar_artworks() in supabase/schema.sql.
 * Empty without Supabase, before the work has an embedding, or when the read fails: the page then shows works of the
 * same section, as it did before, so nothing breaks while embeddings are missing.
 */
export async function fetchSimilarCodes(code: string, howMany: number): Promise<string[]> {
  const supabase = anonSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("similar_artworks", { work_code: code, how_many: howMany });
  if (error) {
    console.error("[similar] unreadable", error.message);
    return [];
  }
  return ((data ?? []) as { code: string }[]).map((r) => r.code);
}

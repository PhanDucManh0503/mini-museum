/**
 * The mediums as admins keep them in the `mediums` table (P3.14, supabase/schema.sql), read as an anonymous visitor
 * like the sections (./themes.ts). repository.listMediums() is the only caller.
 */
import { z } from "zod";
import { anonSupabase } from "@/lib/supabase/server";
import { MediumSchema, type Medium } from "./mediums";

const MediumRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  label_en: z.string(),
  ai_hint: z.string(),
  looking: z.string().nullable(),
  looking_en: z.string().nullable(),
  accepting: z.boolean(),
});

/** Rows of `mediums` as mediums, in the order given. A row that does not fit is left out (and logged). */
export function readMediumRows(rows: unknown[]): Medium[] {
  const mediums: Medium[] = [];
  for (const row of rows) {
    const r = MediumRowSchema.safeParse(row);
    const medium = MediumSchema.safeParse(
      r.success
        ? {
            id: r.data.id,
            label: r.data.label,
            en: r.data.label_en,
            aiHint: r.data.ai_hint,
            looking: r.data.looking ?? undefined,
            lookingEn: r.data.looking_en ?? undefined,
            accepting: r.data.accepting,
          }
        : null,
    );
    if (!medium.success) {
      console.error("[mediums] medium left out:", medium.error.issues[0]?.message);
      continue;
    }
    mediums.push(medium.data);
  }
  return mediums;
}

/**
 * Every medium, in the order admins set. A failed read throws rather than answering "none": a cached empty list would
 * take the medium filter and the posting form's choices off the site for hours.
 */
export async function fetchMediums(): Promise<Medium[]> {
  const supabase = anonSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("mediums")
    .select("id, label, label_en, ai_hint, looking, looking_en, accepting")
    .order("position")
    .order("id");
  if (error) throw new Error(`Could not read the mediums: ${error.message}`);
  return readMediumRows((data ?? []) as unknown[]);
}

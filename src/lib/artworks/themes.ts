/**
 * The exhibition's sections as admins keep them in the `themes` table (DB.11, supabase/schema.sql), read as an
 * anonymous visitor like the published works. repository.listSections() is the only caller.
 */
import { z } from "zod";
import { anonSupabase } from "@/lib/supabase/server";
import { SectionSchema, type Section } from "./sections";

const ThemeRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  label_en: z.string(),
  description: z.string().nullable(),
  letter: z.string(),
  palette: z.string(),
  accepting: z.boolean(),
});

/** Rows of `themes` as sections, in the order given. A row that does not fit is left out (and logged). */
export function readThemeRows(rows: unknown[]): Section[] {
  const sections: Section[] = [];
  for (const row of rows) {
    const r = ThemeRowSchema.safeParse(row);
    const section = SectionSchema.safeParse(
      r.success
        ? {
            id: r.data.id,
            label: r.data.label,
            en: r.data.label_en,
            description: r.data.description ?? undefined,
            letter: r.data.letter,
            palette: r.data.palette,
            accepting: r.data.accepting,
          }
        : null,
    );
    if (!section.success) {
      console.error("[themes] section left out:", section.error.issues[0]?.message);
      continue;
    }
    sections.push(section.data);
  }
  return sections;
}

/**
 * Every section, in the order admins set. A failed read throws rather than answering "none": a cached empty list
 * would take the section filters and the posting form's choices off the site for hours.
 */
export async function fetchSections(): Promise<Section[]> {
  const supabase = anonSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("themes")
    .select("id, label, label_en, description, letter, palette, accepting")
    .order("position")
    .order("id");
  if (error) throw new Error(`Could not read the sections: ${error.message}`);
  return readThemeRows(data ?? []);
}

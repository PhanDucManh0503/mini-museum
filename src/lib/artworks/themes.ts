/**
 * The exhibition's sections as admins keep them in the `themes` table (DB.11, supabase/schema.sql), and the 3D rooms'
 * colour sets in `palettes` (DB.12), read as an anonymous visitor like the published works. repository.listSections()
 * and repository.listPalettes() are the only callers.
 */
import { z } from "zod";
import { anonSupabase } from "@/lib/supabase/server";
import { BUILTIN_PALETTES, PaletteSchema, type Palette } from "./palettes";
import { SectionSchema, type Section } from "./sections";

const ThemeRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  label_en: z.string(),
  description: z.string().nullable(),
  letter: z.string(),
  palette: z.string(),
  accepting: z.boolean(),
  intro: z.string().nullish(),
  intro_en: z.string().nullish(),
  cover_code: z.string().nullish(),
  cover_path: z.string().nullish(),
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
            intro: r.data.intro ?? undefined,
            introEn: r.data.intro_en ?? undefined,
            coverCode: r.data.cover_code ?? undefined,
            coverPath: r.data.cover_path ?? undefined,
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

const SECTION_COLUMNS = "id, label, label_en, description, letter, palette, accepting";
const DB12_COLUMNS = "intro, intro_en, cover_code, cover_path";

/**
 * Whether a read failed only because the project's database does not have DB.12's columns or table yet: for the few
 * minutes after a deploy, before CI runs supabase/schema.sql on it. Pages then read what was there before.
 */
export function beforeDb12(error: { code?: string } | null): boolean {
  return error?.code === "42703" || error?.code === "42P01" || error?.code === "PGRST204" || error?.code === "PGRST205";
}

/**
 * Every section, in the order admins set. A failed read throws rather than answering "none": a cached empty list
 * would take the section filters and the posting form's choices off the site for hours.
 */
export async function fetchSections(): Promise<Section[]> {
  const supabase = anonSupabase();
  if (!supabase) return [];
  const read = (columns: string) => supabase.from("themes").select(columns).order("position").order("id");
  let { data, error } = await read(`${SECTION_COLUMNS}, ${DB12_COLUMNS}`);
  if (beforeDb12(error)) ({ data, error } = await read(SECTION_COLUMNS));
  if (error) throw new Error(`Could not read the sections: ${error.message}`);
  return readThemeRows((data ?? []) as unknown[]);
}

const PaletteRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  builtin: z.boolean(),
  wall: z.string(),
  accent: z.string(),
  floor: z.string(),
  floor_line: z.string(),
  ceiling: z.string(),
  skirting: z.string(),
  light: z.string(),
  laylight: z.string(),
  background: z.string(),
  banner_text: z.string(),
  banner_sub: z.string(),
});

/** Rows of `palettes` as palettes, in the order given. A row that does not fit is left out (and logged). */
export function readPaletteRows(rows: unknown[]): Palette[] {
  const palettes: Palette[] = [];
  for (const row of rows) {
    const r = PaletteRowSchema.safeParse(row);
    const palette = PaletteSchema.safeParse(
      r.success
        ? {
            id: r.data.id,
            label: r.data.label,
            builtin: r.data.builtin,
            colours: {
              wall: r.data.wall,
              accent: r.data.accent,
              floor: r.data.floor,
              floorLine: r.data.floor_line,
              ceiling: r.data.ceiling,
              skirting: r.data.skirting,
              light: r.data.light,
              laylight: r.data.laylight,
              background: r.data.background,
              bannerText: r.data.banner_text,
              bannerSub: r.data.banner_sub,
            },
          }
        : null,
    );
    if (!palette.success) {
      console.error("[palettes] palette left out:", palette.error.issues[0]?.message);
      continue;
    }
    palettes.push(palette.data);
  }
  return palettes;
}

/**
 * Every palette, built-in ones first, then admins' in the order they were made. The built-in ones while the table is
 * not there yet (beforeDb12). A failed read throws, like fetchSections().
 */
export async function fetchPalettes(): Promise<Palette[]> {
  const supabase = anonSupabase();
  if (!supabase) return BUILTIN_PALETTES;
  const { data, error } = await supabase
    .from("palettes")
    .select(
      "id, label, builtin, wall, accent, floor, floor_line, ceiling, skirting, light, laylight, background, " +
        "banner_text, banner_sub",
    )
    .order("position")
    .order("id");
  if (beforeDb12(error)) return BUILTIN_PALETTES;
  if (error) throw new Error(`Could not read the palettes: ${error.message}`);
  return readPaletteRows(data ?? []);
}

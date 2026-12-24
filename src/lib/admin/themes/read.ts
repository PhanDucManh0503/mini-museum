import { z } from "zod";
import { WORK_STATUSES, type WorkStatus } from "@/lib/admin/works/read";
import { BUILTIN_PALETTES, type Palette } from "@/lib/artworks/palettes";
import { publicImageUrl } from "@/lib/artworks/published";
import { beforeDb12, readPaletteRows } from "@/lib/artworks/themes";
import { serverSupabase, supabaseConfig } from "@/lib/supabase/server";
import { SECTION_WORKS_LIMIT, type SectionRow } from "./form";

/**
 * How many works a section holds: all of them (any status), those on show, and students' edits of works (waiting for
 * review, or refused and kept for the student to read). A section with any of these cannot be deleted.
 */
export type SectionCounts = { works: number; onShow: number; edits: number };

/** What a section's own page edits besides its row on the list (DB.12). "" or null for none. */
export type SectionExtra = {
  intro: string;
  introEn: string;
  coverCode: string | null;
  coverPath: string | null;
  /** Its own last change: the base of a save from its page. */
  updatedAt: string;
};

export type SectionsEditor = {
  rows: SectionRow[];
  /** The newest change to the list: the next save's base. */
  base: string;
  counts: Record<string, SectionCounts>;
  extra: Record<string, SectionExtra>;
};

const ThemeRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  label_en: z.string(),
  description: z.string().nullable(),
  letter: z.string(),
  palette: z.string(),
  accepting: z.boolean(),
  updated_at: z.string(),
  intro: z.string().nullish(),
  intro_en: z.string().nullish(),
  cover_code: z.string().nullish(),
  cover_path: z.string().nullish(),
});

/**
 * The newest of Postgres times as PostgREST writes them ("2026-12-19T03:21:14.236999+00:00"), kept as written: a
 * Date has only milliseconds, and the save compares to the microsecond.
 */
export function newest(times: string[]): string | null {
  const key = (t: string) => {
    const fraction = /\.(\d+)/.exec(t)?.[1] ?? "";
    return [Date.parse(t), Number(fraction.padEnd(6, "0").slice(0, 6))] as const;
  };
  let best: string | null = null;
  for (const t of times) {
    if (best === null) best = t;
    else {
      const [a, b] = [key(t), key(best)];
      if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) best = t;
    }
  }
  return best;
}

/** `themes` rows, in their order, as the page edits them, with the base; null when one does not fit. */
export function toSectionRows(data: unknown[]): { rows: SectionRow[]; base: string } | null {
  const parsed = z.array(ThemeRowSchema).safeParse(data);
  if (!parsed.success) return null;
  const base = newest(parsed.data.map((r) => r.updated_at));
  if (base === null) return null;
  return {
    rows: parsed.data.map((r) => ({
      id: r.id,
      label: r.label,
      en: r.label_en,
      description: r.description ?? "",
      letter: r.letter,
      palette: r.palette,
      accepting: r.accepting,
      isNew: false,
    })),
    base,
  };
}

/** What each section's page edits besides its row on the list, by id; empty when a row does not fit. */
export function toSectionExtras(data: unknown[]): Record<string, SectionExtra> {
  const parsed = z.array(ThemeRowSchema).safeParse(data);
  if (!parsed.success) return {};
  return Object.fromEntries(
    parsed.data.map((r) => [
      r.id,
      {
        intro: r.intro ?? "",
        introEn: r.intro_en ?? "",
        coverCode: r.cover_code ?? null,
        coverPath: r.cover_path ?? null,
        updatedAt: r.updated_at,
      },
    ]),
  );
}

const SECTION_COLUMNS = "id, label, label_en, description, letter, palette, accepting, updated_at";
const DB12_COLUMNS = "intro, intro_en, cover_code, cover_path";

/**
 * What /admin/themes starts from: every section read fresh, never from the cache, so an admin never edits an old
 * copy, and what each holds. Null without Supabase or when a read fails. Call after requireAdmin().
 */
export async function loadSectionsEditor(): Promise<SectionsEditor | null> {
  const supabase = await serverSupabase();
  if (!supabase) return null;
  // Before CI runs schema.sql on the project after a deploy, DB.12's columns are not there yet.
  const select = (columns: string) => supabase.from("themes").select(columns).order("position").order("id");
  let { data, error } = await select(`${SECTION_COLUMNS}, ${DB12_COLUMNS}`);
  if (beforeDb12(error)) ({ data, error } = await select(SECTION_COLUMNS));
  if (error) {
    console.error("[themes] read failed", error.message);
    return null;
  }
  const rows = (data ?? []) as unknown[];
  const read = toSectionRows(rows);
  if (!read) return null;

  // Counted in the database: PostgREST returns at most 1000 rows, more works than that would be cut off.
  const count = async (table: "artworks" | "artwork_edits", id: string, onShow = false) => {
    let query = supabase
      .from(table)
      .select(table === "artworks" ? "id" : "artwork_id", { count: "exact", head: true })
      .eq("theme", id);
    if (onShow) query = query.eq("status", "approved");
    const { count, error } = await query;
    if (error) throw new Error(`Could not count the works of ${id}: ${error.message}`);
    return count ?? 0;
  };
  const counts: Record<string, SectionCounts> = {};
  try {
    await Promise.all(
      read.rows.map(async ({ id }) => {
        const [works, onShow, edits] = await Promise.all([
          count("artworks", id),
          count("artworks", id, true),
          count("artwork_edits", id),
        ]);
        counts[id] = { works, onShow, edits };
      }),
    );
  } catch (e) {
    console.error("[themes] counts failed", e instanceof Error ? e.message : e);
    return null;
  }
  return { ...read, counts, extra: toSectionExtras(rows) };
}

export type PaletteList = {
  /** Built-in ones first, then admins' in the order they were made. */
  palettes: Palette[];
  /** Each palette admins made: when it was last saved, the next save's base. */
  bases: Record<string, string>;
};

/**
 * Every palette, read fresh, never from the cache, so an admin never edits an old copy. The built-in ones without
 * Supabase or before the table is there; null when a read fails. Call after requireAdmin().
 */
export async function loadPalettes(): Promise<PaletteList | null> {
  const supabase = await serverSupabase();
  if (!supabase) return { palettes: BUILTIN_PALETTES, bases: {} };
  const { data, error } = await supabase
    .from("palettes")
    .select(
      "id, label, builtin, wall, accent, floor, floor_line, ceiling, skirting, light, laylight, background, " +
        "banner_text, banner_sub, updated_at",
    )
    .order("position")
    .order("id");
  if (beforeDb12(error)) return { palettes: BUILTIN_PALETTES, bases: {} };
  if (error) {
    console.error("[palettes] read failed", error.message);
    return null;
  }
  const rows = (data ?? []) as unknown as { id: string; builtin: boolean; updated_at: string }[];
  const bases = Object.fromEntries(rows.filter((r) => !r.builtin).map((r) => [r.id, r.updated_at]));
  return { palettes: readPaletteRows(rows), bases };
}

/** A work as a section's page lists it (DB.12): any status, drafts too, since each keeps the section from deletion. */
export type SectionWork = {
  code: string;
  title: string;
  artist: string;
  status: WorkStatus;
  statusLabel: string;
  /** Not sent yet (no picture): a student's unfinished post. */
  draft: boolean;
  /** The public texture while shown, otherwise a 10-minute link to the original; null for a draft. */
  thumbUrl: string | null;
};

export type WorkRow = {
  code: string;
  title: string;
  status: WorkStatus;
  original_path: string | null;
  texture_path: string | null;
  artist_name: string | null;
  owner: { display_name: string } | null;
};

/**
 * The works filed in section `id`, at most SECTION_WORKS_LIMIT: on show first ("approved" also sorts first), then by
 * status, newest first; null when the read fails. Read as the signed-in
 * admin. Call after checking they are an admin.
 */
export async function loadSectionWorks(id: string): Promise<SectionWork[] | null> {
  const supabase = await serverSupabase();
  const config = supabaseConfig();
  if (!supabase || !config) return [];
  const { data, error } = await supabase
    .from("artworks")
    .select("code, title, status, original_path, texture_path, artist_name, owner:profiles!owner_id(display_name)")
    .eq("theme", id)
    .order("status")
    .order("submitted_at", { ascending: false, nullsFirst: false })
    .limit(SECTION_WORKS_LIMIT)
    .overrideTypes<WorkRow[], { merge: false }>();
  if (error) {
    console.error("[themes] works unreadable", error.message);
    return null;
  }
  const rows = data ?? [];
  const privatePaths = rows.filter((r) => !r.texture_path && r.original_path).map((r) => r.original_path!);
  const links = new Map<string, string>();
  if (privatePaths.length > 0) {
    const { data: signed, error: linkError } = await supabase.storage
      .from("originals")
      .createSignedUrls(privatePaths, 600);
    if (linkError) console.error("[themes] picture links failed", linkError.message);
    for (const l of signed ?? []) if (!l.error && l.path && l.signedUrl) links.set(l.path, l.signedUrl);
  }
  return sectionWorks(rows, (r) =>
    r.texture_path
      ? publicImageUrl(config.url, r.texture_path)
      : r.original_path
        ? (links.get(r.original_path) ?? null)
        : null,
  );
}

/** Rows as the page lists them: on show first (those may be the section's picture), the order kept otherwise. */
export function sectionWorks(rows: WorkRow[], thumb: (r: WorkRow) => string | null): SectionWork[] {
  const label = (status: WorkStatus) => WORK_STATUSES.find((s) => s.id === status)?.label ?? status;
  return rows
    .map((r) => ({
      code: r.code,
      title: r.title,
      artist: r.owner?.display_name ?? r.artist_name ?? "",
      status: r.status,
      statusLabel: r.original_path ? label(r.status) : "Bản nháp, chưa gửi",
      draft: !r.original_path,
      thumbUrl: thumb(r),
    }))
    .sort((a, b) => Number(b.status === "approved") - Number(a.status === "approved"));
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { SECTION_BUCKET } from "@/lib/artworks/buckets";
import { paletteColumns, sectionPicturePath, type PaletteForm, type SectionForm, type SectionRow } from "./form";

/**
 * Changes to the sections (DB.11, DB.12) and the rooms' palettes as the signed-in admin, each one call to a function
 * in supabase/schema.sql that checks again that they are an admin and writes audit_log: admin_save_themes(),
 * admin_move_theme_works(), admin_delete_theme(), admin_save_theme(), admin_move_works(), admin_save_palette(),
 * admin_delete_palette(). Pictures uploaded for a section go to the `sections` bucket, as the admin.
 */
type Rpc = Pick<SupabaseClient, "rpc">;
type Failed = { ok: false; reason: "not_allowed" } | { ok: false; reason: "failed"; error: string };

export type SaveSectionsResult =
  | { ok: true; savedAt: string }
  | Failed
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "invalid" };

/** Saves the whole list in its order. `base`: the newest change the page was opened with. */
export async function saveSections(supabase: Rpc, rows: SectionRow[], base: string): Promise<SaveSectionsResult> {
  const { data, error } = await supabase.rpc("admin_save_themes", {
    rows: rows.map((r) => ({
      id: r.id,
      label: r.label,
      label_en: r.en,
      ...(r.description && { description: r.description }),
      letter: r.letter,
      palette: r.palette,
      accepting: r.accepting,
      ...(r.isNew && { new: true }),
    })),
    base,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // Someone saved, added or deleted a section since the page was read.
    if (error.code === "40001") return { ok: false, reason: "stale" };
    // 22023: refused by the function; 23514, 23502, 23505: a check on the table (the form checks the same first);
    // 23503: a palette that is no longer there (deleted meanwhile).
    if (["22023", "23514", "23502", "23505", "23503"].includes(error.code)) return { ok: false, reason: "invalid" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "string") return { ok: false, reason: "failed", error: "no time returned" };
  return { ok: true, savedAt: data };
}

export type MoveWorksResult = { ok: true; moved: number } | Failed | { ok: false; reason: "missing" };

/** Moves every work of section `from`, and its edits waiting for review, to section `to`. */
export async function moveSectionWorks(supabase: Rpc, from: string, to: string): Promise<MoveWorksResult> {
  const { data, error } = await supabase.rpc("admin_move_theme_works", { from_id: from, to_id: to });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // P0002: a section that is gone; 22023: the same section twice.
    if (error.code === "P0002" || error.code === "22023") return { ok: false, reason: "missing" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "number") return { ok: false, reason: "failed", error: "no count returned" };
  return { ok: true, moved: data };
}

export type DeleteSectionResult =
  | { ok: true; picture: string | null }
  | Failed
  | { ok: false; reason: "has_works" }
  | { ok: false; reason: "last_open" }
  | { ok: false; reason: "missing" };

/**
 * Deletes a section with no works, nor edits waiting for review. `picture`: the file uploaded for it, to delete from
 * storage.
 */
export async function deleteSection(supabase: Rpc, id: string): Promise<DeleteSectionResult> {
  const { data, error } = await supabase.rpc("admin_delete_theme", { theme_id: id });
  if (!error) return { ok: true, picture: typeof data === "string" && data ? data : null };
  if (error.code === "42501") return { ok: false, reason: "not_allowed" };
  // Refused by the function, or by the foreign key when a student posted into it just then.
  if (error.code === "23503") return { ok: false, reason: "has_works" };
  if (error.code === "P0001") return { ok: false, reason: "last_open" };
  if (error.code === "P0002") return { ok: false, reason: "missing" };
  return { ok: false, reason: "failed", error: error.message };
}

export type SaveSectionResult =
  | { ok: true; savedAt: string; replacedPicture: string | null }
  | Failed
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "missing" }
  | { ok: false; reason: "letter_taken" }
  | { ok: false; reason: "no_palette" }
  | { ok: false; reason: "invalid" };

/**
 * Saves one section from its page (DB.12). `replacedPicture`: the file uploaded for it before, no longer its picture,
 * to delete from storage.
 */
export async function saveSection(supabase: Rpc, s: SectionForm): Promise<SaveSectionResult> {
  const { data, error } = await supabase.rpc("admin_save_theme", {
    theme_id: s.id,
    label: s.label,
    label_en: s.en,
    description: s.description,
    intro: s.intro,
    intro_en: s.introEn,
    letter: s.letter,
    palette: s.palette,
    accepting: s.accepting,
    cover_code: s.coverCode,
    cover_path: s.coverPath,
    base: s.base,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // Someone saved this section since the page was read.
    if (error.code === "40001") return { ok: false, reason: "stale" };
    // The section is gone, or the uploaded picture is not in the bucket.
    if (error.code === "P0002") return { ok: false, reason: "missing" };
    // Another section has the letter (the unique constraint).
    if (error.code === "23505") return { ok: false, reason: "letter_taken" };
    // A palette deleted meanwhile (the foreign key).
    if (error.code === "23503") return { ok: false, reason: "no_palette" };
    // 22023: the last section taking new works closing, or a picture that is not a work of it on show; 23514, 23502:
    // a check on the table (the form checks the same first).
    if (["22023", "23514", "23502"].includes(error.code)) return { ok: false, reason: "invalid" };
    return { ok: false, reason: "failed", error: error.message };
  }
  const result = data as { saved_at?: unknown; replaced_picture?: unknown } | null;
  if (!result || typeof result !== "object" || typeof result.saved_at !== "string") {
    return { ok: false, reason: "failed", error: "no time returned" };
  }
  const replaced = typeof result.replaced_picture === "string" ? result.replaced_picture : null;
  return { ok: true, savedAt: result.saved_at, replacedPicture: replaced };
}

/** Moves some works (by code), and their edits waiting for review, to section `to`. Works already there are skipped. */
export async function moveWorks(supabase: Rpc, codes: string[], to: string): Promise<MoveWorksResult> {
  const { data, error } = await supabase.rpc("admin_move_works", { codes, to_id: to });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // P0002: a section that is gone; 22023: no works, or too many (the form checks first).
    if (error.code === "P0002" || error.code === "22023") return { ok: false, reason: "missing" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "number") return { ok: false, reason: "failed", error: "no count returned" };
  return { ok: true, moved: data };
}

/**
 * A signed link for the browser to upload a picture for section `id` to a new path, made as the admin (only admins
 * may add to the bucket). The file is the section's only once the section is saved with its path.
 */
export async function startSectionPictureUpload(
  supabase: Pick<SupabaseClient, "storage">,
  id: string,
  random: string = crypto.randomUUID(),
): Promise<{ path: string; token: string } | { error: string }> {
  const path = sectionPicturePath(id, random);
  const { data, error } = await supabase.storage.from(SECTION_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: error?.message ?? "no upload link" };
  return { path, token: data.token };
}

/**
 * Deletes pictures no section uses any more: one a save replaced, one of a deleted section, or one uploaded for a save
 * that failed. A file left behind costs a little storage and nothing else, so a failure is only logged.
 */
export async function deleteSectionPictures(
  supabase: Pick<SupabaseClient, "storage">,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(SECTION_BUCKET).remove(paths);
  if (error) console.error("[themes] could not delete old pictures", paths, error.message);
}

export type SavePaletteResult =
  | { ok: true; savedAt: string }
  | Failed
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "builtin" }
  | { ok: false; reason: "invalid" };

/** Saves a palette admins made, a new one when `base` is "" (its id then made by the caller). */
export async function savePalette(supabase: Rpc, p: PaletteForm & { id: string }): Promise<SavePaletteResult> {
  const { data, error } = await supabase.rpc("admin_save_palette", {
    palette_id: p.id,
    label: p.label,
    colours: paletteColumns(p.colours),
    base: p.base || null,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "not_allowed" };
    // Someone saved or deleted it since the page was read, or made one with this id.
    if (error.code === "40001") return { ok: false, reason: "stale" };
    if (error.code === "P0001") return { ok: false, reason: "builtin" };
    // 22023: colours refused by the function; 23514: a check on the table (the form checks the same first).
    if (error.code === "22023" || error.code === "23514") return { ok: false, reason: "invalid" };
    return { ok: false, reason: "failed", error: error.message };
  }
  if (typeof data !== "string") return { ok: false, reason: "failed", error: "no time returned" };
  return { ok: true, savedAt: data };
}

export type DeletePaletteResult =
  | { ok: true }
  | Failed
  | { ok: false; reason: "in_use" }
  | { ok: false; reason: "builtin" }
  | { ok: false; reason: "missing" };

/** Deletes a palette admins made that no section uses. */
export async function deletePalette(supabase: Rpc, id: string): Promise<DeletePaletteResult> {
  const { error } = await supabase.rpc("admin_delete_palette", { palette_id: id });
  if (!error) return { ok: true };
  if (error.code === "42501") return { ok: false, reason: "not_allowed" };
  if (error.code === "23503") return { ok: false, reason: "in_use" };
  if (error.code === "P0001") return { ok: false, reason: "builtin" };
  if (error.code === "P0002") return { ok: false, reason: "missing" };
  return { ok: false, reason: "failed", error: error.message };
}

import { z } from "zod";
import { COLOUR_KEYS, PaletteIdSchema, RoomPaletteSchema, type RoomPalette } from "@/lib/artworks/palettes";
import { ArtworkCodeSchema } from "@/lib/artworks/schema";
import { SectionIdSchema } from "@/lib/artworks/sections";
import { bannerReads } from "./palette-derive";

/** Match the checks on `themes` and admin_save_themes() in supabase/schema.sql: one letter each, so 26 at most. */
export const SECTION_LIMITS = { name: 40, description: 300, intro: 500, id: 30, sections: 26 } as const;

const name = (what: string) =>
  z
    .string()
    .trim()
    .min(1, `${what} không được để trống.`)
    .max(SECTION_LIMITS.name, `${what} dài quá ${SECTION_LIMITS.name} ký tự.`);

/** One section as /admin/themes edits it (DB.11). An empty description is "" here and saved as none. */
export const SectionRowSchema = z.object({
  id: SectionIdSchema,
  label: name("Tên khu"),
  en: name("Tên tiếng Anh"),
  description: z
    .string()
    .trim()
    .max(SECTION_LIMITS.description, `Mô tả dài quá ${SECTION_LIMITS.description} ký tự.`),
  letter: z.string().regex(/^[A-Z]$/, "Chữ cái là một chữ in hoa từ A tới Z."),
  /** A room colour set's id: one of the `palettes` table (src/lib/artworks/palettes.ts). */
  palette: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Chọn một bộ màu.").max(30),
  accepting: z.boolean(),
  /** Added on this page and not saved yet: its id may still change, and the database must not have it. */
  isNew: z.boolean(),
});
export type SectionRow = z.infer<typeof SectionRowSchema>;

/** The whole list, in the order visitors see it. */
export const SectionsFormSchema = z
  .array(SectionRowSchema)
  .min(1, "Cần ít nhất một khu.")
  .max(SECTION_LIMITS.sections, `Có tối đa ${SECTION_LIMITS.sections} khu (mỗi khu một chữ cái).`)
  .superRefine((rows, ctx) => {
    const twice = (key: "id" | "letter") => rows.find((r, i) => rows.findIndex((o) => o[key] === r[key]) < i);
    const id = twice("id");
    if (id) ctx.addIssue({ code: "custom", message: `Hai khu cùng mã “${id.id}”.` });
    const letter = twice("letter");
    if (letter) ctx.addIssue({ code: "custom", message: `Hai khu cùng chữ cái ${letter.letter}.` });
    if (!rows.some((r) => r.accepting)) {
      ctx.addIssue({ code: "custom", message: "Cần ít nhất một khu nhận tranh mới, để học sinh còn chỗ đăng." });
    }
  });

/** The same list always gives the same text: the page compares it with the saved one to know what is not saved yet. */
export function sectionsKey(rows: SectionRow[]): string {
  const t = (s: string) => s.trim();
  return JSON.stringify(
    rows.map((r) => [r.id, t(r.label), t(r.en), t(r.description), r.letter, r.palette, r.accepting, r.isNew]),
  );
}

/**
 * The id of a section named `label`: its words without accents, joined by hyphens ("Danh nhân" → "danh-nhan"), and
 * "-2", "-3"… after it while `taken` has it. Never "lobby" (the 3D hall); "khu" when the name has no letters to use.
 */
export function sectionIdFrom(label: string, taken: ReadonlySet<string>): string {
  return idFrom(label, taken, "khu");
}

/** The id of a new palette named `label` (DB.12), made the way a section's is; "bo-mau" for a name with no letters. */
export function paletteIdFrom(label: string, taken: ReadonlySet<string>): string {
  return idFrom(label, taken, "bo-mau");
}

function idFrom(label: string, taken: ReadonlySet<string>, fallback: string): string {
  const words = label
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  let base = words.slice(0, SECTION_LIMITS.id - 3).replace(/-+$/, "");
  if (base.length < 2 || base === "lobby") base = fallback;
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** A letter no section has: the first of `label` (without its accent) when free, else the first free from A. */
export function freeLetter(label: string, taken: ReadonlySet<string>): string | null {
  const first = sectionIdFrom(label, new Set()).charAt(0).toUpperCase();
  if (/^[A-Z]$/.test(first) && !taken.has(first)) return first;
  for (let c = 65; c <= 90; c++) {
    const letter = String.fromCharCode(c);
    if (!taken.has(letter)) return letter;
  }
  return null;
}

/**
 * Reads the save form: the list as JSON in `sections`, and `base`, the newest change the page was opened with. The
 * first problem, in words for the admin, or what to save.
 */
export function readSectionsForm(form: FormData): { error: string } | { rows: SectionRow[]; base: string } {
  const base = form.get("base");
  let json: unknown;
  try {
    json = JSON.parse(String(form.get("sections") ?? ""));
  } catch {
    json = undefined;
  }
  if (json === undefined || typeof base !== "string" || base === "") {
    return { error: "Không đọc được danh sách khu, tải lại trang rồi thử lại." };
  }
  const parsed = SectionsFormSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const [index] = issue.path;
    return { error: (typeof index === "number" ? `Khu ${index + 1}: ` : "") + issue.message };
  }
  return { rows: parsed.data, base };
}

// ─── One section's page (DB.12) ─────────────────────────────────────────────────────────────────────────────

/** A picture uploaded for a section: matches the `sections` bucket in supabase/schema.sql. */
export const SECTION_PICTURE = { type: "image/webp", maxBytes: 2 * 1024 * 1024 } as const;

/** Where a picture uploaded for section `id` goes: a new name every time, so a file is never replaced. */
export function sectionPicturePath(id: string, random: string): string {
  return `${id}/${random.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 64)}.webp`;
}

/** Whether `path` is a picture of section `id` in the bucket (the check on themes.cover_path). */
export function isSectionPicturePathOf(id: string, path: string): boolean {
  return path.startsWith(`${id}/`) && /^[a-z0-9-]+\/[a-z0-9-]{1,64}\.webp$/.test(path);
}

/** Why the bucket would refuse this file, in words for the admin, or null. */
export function pictureFileProblem(file: { type: string; size: number }): string | null {
  if (file.type !== SECTION_PICTURE.type) return "Ảnh phải ở dạng WebP (trang tự đổi khi chọn ảnh).";
  if (file.size > SECTION_PICTURE.maxBytes) return "Ảnh lớn quá 2 MB, chọn ảnh khác.";
  if (file.size === 0) return "File ảnh trống, chọn ảnh khác.";
  return null;
}

const intro = (what: string) =>
  z.string().trim().max(SECTION_LIMITS.intro, `${what} dài quá ${SECTION_LIMITS.intro} ký tự.`);

/** Works per section a page lists; a section rarely has more. */
export const SECTION_WORKS_LIMIT = 500;

/** One section as its page saves it (admin_save_theme()). Empty texts are "" and saved as none. */
export const SectionFormSchema = SectionRowSchema.omit({ isNew: true })
  .extend({
    intro: intro("Lời giới thiệu"),
    introEn: intro("Lời giới thiệu tiếng Anh"),
    /** Its picture: one of its works on show, or a file uploaded for it, or neither (its first work). */
    coverCode: ArtworkCodeSchema.nullable(),
    coverPath: z.string().nullable(),
    /** Its updated_at when the page was opened. */
    base: z.string().min(1),
  })
  .superRefine((s, ctx) => {
    if (s.coverCode && s.coverPath) ctx.addIssue({ code: "custom", message: "Chọn một ảnh cho khu thôi." });
    if (s.coverPath && !isSectionPicturePathOf(s.id, s.coverPath)) {
      ctx.addIssue({ code: "custom", message: "Ảnh tải lên không thuộc khu này, chọn lại ảnh." });
    }
  });
export type SectionForm = z.infer<typeof SectionFormSchema>;

/** Reads the form of /admin/themes/[id]: the first problem, in words for the admin, or the section to save. */
export function readSectionForm(form: FormData): { error: string } | { section: SectionForm } {
  const text = (key: string) => {
    const v = form.get(key);
    return typeof v === "string" ? v : "";
  };
  const orNull = (key: string) => text(key) || null;
  const parsed = SectionFormSchema.safeParse({
    id: text("id"),
    label: text("label"),
    en: text("en"),
    description: text("description"),
    intro: text("intro"),
    introEn: text("introEn"),
    letter: text("letter"),
    palette: text("palette"),
    accepting: text("accepting") === "1",
    coverCode: orNull("coverCode"),
    coverPath: orNull("coverPath"),
    base: text("base"),
  });
  if (parsed.success) return { section: parsed.data };
  const issue = parsed.error.issues[0];
  if (issue.path[0] === "id" || issue.path[0] === "base") {
    return { error: "Không đọc được khu này, tải lại trang rồi thử lại." };
  }
  return { error: issue.message };
}

/** At most this many works move in one go (admin_move_works()). */
export const MOVE_LIMIT = 200;

/** Reads a move of some works (`codes`, each once) to section `to`: the first problem, or what to move. */
export function readMoveWorksForm(form: FormData): { error: string } | { codes: string[]; to: string } {
  const to = SectionIdSchema.safeParse(form.get("to"));
  if (!to.success) return { error: "Chọn khu muốn chuyển tranh sang." };
  const codes = [...new Set(form.getAll("codes"))];
  if (codes.length === 0) return { error: "Chọn ít nhất một tranh." };
  if (codes.length > MOVE_LIMIT) return { error: `Mỗi lần chuyển tối đa ${MOVE_LIMIT} tranh.` };
  if (!codes.every((c) => ArtworkCodeSchema.safeParse(c).success)) {
    return { error: "Có mã tranh không đúng, tải lại trang rồi thử lại." };
  }
  return { codes: codes as string[], to: to.data };
}

// ─── Palettes (DB.12) ───────────────────────────────────────────────────────────────────────────────────────

/** A palette as /admin/themes saves it: `id` and `base` are empty for a new one. */
export const PaletteFormSchema = z
  .object({
    id: z.union([PaletteIdSchema, z.literal("")]),
    label: z.string().trim().min(1, "Tên bộ màu không được để trống.").max(40, "Tên bộ màu dài quá 40 ký tự."),
    colours: RoomPaletteSchema,
    base: z.string(),
  })
  .superRefine((p, ctx) => {
    if (!bannerReads(p.colours)) {
      ctx.addIssue({
        code: "custom",
        message: "Chữ tên khu khó đọc trên tường màu nhấn (độ tương phản dưới 3): chọn màu chữ khác.",
      });
    }
    if ((p.id === "") !== (p.base === "")) ctx.addIssue({ code: "custom", path: ["id"], message: "base" });
  });
export type PaletteForm = z.infer<typeof PaletteFormSchema>;

/** Reads the palette form: `id`, `label`, `base`, and each colour by its name in COLOUR_KEYS. */
export function readPaletteForm(form: FormData): { error: string } | { palette: PaletteForm } {
  const text = (key: string) => {
    const v = form.get(key);
    return typeof v === "string" ? v : "";
  };
  const colours = Object.fromEntries(COLOUR_KEYS.map((k) => [k, text(k).toLowerCase()]));
  const parsed = PaletteFormSchema.safeParse({ id: text("id"), label: text("label"), colours, base: text("base") });
  if (parsed.success) return { palette: parsed.data };
  const issue = parsed.error.issues[0];
  if (issue.path[0] === "id") return { error: "Không đọc được bộ màu này, tải lại trang rồi thử lại." };
  if (issue.path[0] === "colours") return { error: "Có màu chưa đúng dạng #rrggbb, chọn lại màu." };
  return { error: issue.message };
}

/** The colours as admin_save_palette() takes them: the `palettes` table's column names. */
export function paletteColumns(colours: RoomPalette): Record<string, string> {
  const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
  return Object.fromEntries(COLOUR_KEYS.map((k) => [snake(k), colours[k]]));
}

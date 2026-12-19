import { z } from "zod";
import { SectionIdSchema } from "@/lib/artworks/sections";

/** Match the checks on `themes` and admin_save_themes() in supabase/schema.sql: one letter each, so 26 at most. */
export const SECTION_LIMITS = { name: 40, description: 300, id: 30, sections: 26 } as const;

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
  /** A room colour set's name; the page offers the ones in src/components/gallery-3d/palettes.ts. */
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
  const words = label
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  let base = words.slice(0, SECTION_LIMITS.id - 3).replace(/-+$/, "");
  if (base.length < 2 || base === "lobby") base = "khu";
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

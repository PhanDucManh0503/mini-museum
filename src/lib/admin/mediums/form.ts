import { z } from "zod";
import { MediumIdSchema, NO_MEDIUM } from "@/lib/artworks/mediums";

/** Match the checks on `mediums` and admin_save_mediums() in supabase/schema.sql (and MediumSchema). */
export const MEDIUM_LIMITS = { id: 30, name: 40, aiHint: 200, looking: 400, mediums: 30 } as const;

const text = (what: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${what} không được để trống.`)
    .max(max, `${what} dài quá ${max} ký tự.`);
const optional = (what: string) =>
  z.string().trim().max(MEDIUM_LIMITS.looking, `${what} dài quá ${MEDIUM_LIMITS.looking} ký tự.`);

/** One medium as /admin/mediums edits it (P3.14). An empty "looking" text is "" here and saved as none. */
export const MediumRowSchema = z
  .object({
    id: z.string().refine((id) => MediumIdSchema.safeParse(id).success, {
      message:
        `Mã chất liệu dài 2–${MEDIUM_LIMITS.id} ký tự, chỉ gồm chữ thường không dấu, số và gạch nối giữa các chữ ` +
        `(vd. chi-mau), và không được là “${NO_MEDIUM}”.`,
    }),
    label: text("Tên chất liệu", MEDIUM_LIMITS.name),
    en: text("Tên tiếng Anh", MEDIUM_LIMITS.name),
    aiHint: text("Gợi ý cho AI", MEDIUM_LIMITS.aiHint),
    looking: optional("Cách xem tranh"),
    lookingEn: optional("Cách xem tranh tiếng Anh"),
    accepting: z.boolean(),
    /** Added on this page and not saved yet: its id may still change, and the database must not have it. */
    isNew: z.boolean(),
  })
  .refine((m) => m.looking !== "" || m.lookingEn === "", {
    // The artwork page shows the English text only next to a Vietnamese one (lookingText()).
    message: "Có cách xem tranh tiếng Anh thì cần cả tiếng Việt.",
  });
export type MediumRow = z.infer<typeof MediumRowSchema>;

/** The whole list, in the order the posting form and the gallery's filter show it. */
export const MediumsFormSchema = z
  .array(MediumRowSchema)
  .max(MEDIUM_LIMITS.mediums, `Có tối đa ${MEDIUM_LIMITS.mediums} chất liệu.`)
  .superRefine((rows, ctx) => {
    const twice = rows.find((r, i) => rows.findIndex((o) => o.id === r.id) < i);
    if (twice) ctx.addIssue({ code: "custom", message: `Hai chất liệu cùng mã “${twice.id}”.` });
  });

/** The first problem with the list, in words for the admin ("Chất liệu 2: …"), or null. */
export function mediumsProblem(rows: unknown): string | null {
  const parsed = MediumsFormSchema.safeParse(rows);
  if (parsed.success) return null;
  const issue = parsed.error.issues[0];
  const [index] = issue.path;
  return (typeof index === "number" ? `Chất liệu ${index + 1}: ` : "") + issue.message;
}

/** The same list always gives the same text: the page compares it with the saved one to know what is not saved yet. */
export function mediumsKey(rows: MediumRow[]): string {
  const t = (s: string) => s.trim();
  return JSON.stringify(
    rows.map((r) => [r.id, t(r.label), t(r.en), t(r.aiHint), t(r.looking), t(r.lookingEn), r.accepting, r.isNew]),
  );
}

/**
 * A suggested id for a new medium named `label`: its words without accents, joined by hyphens ("Sáp màu" →
 * "sap-mau"), and "-2", "-3"… after it while `taken` has it. "chat-lieu" when the name gives no usable id.
 */
export function mediumIdFrom(label: string, taken: ReadonlySet<string>): string {
  const words = label
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  let base = words.slice(0, MEDIUM_LIMITS.id - 3).replace(/-+$/, "");
  if (base.length < 2 || base === NO_MEDIUM) base = "chat-lieu";
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/**
 * Reads the save form: the list as JSON in `mediums`, and `base`, the newest change the page was opened with ("" for
 * an empty list, sent as null). The first problem, in words for the admin, or what to save.
 */
export function readMediumsForm(form: FormData): { error: string } | { rows: MediumRow[]; base: string | null } {
  const base = form.get("base");
  let json: unknown;
  try {
    json = JSON.parse(String(form.get("mediums") ?? ""));
  } catch {
    json = undefined;
  }
  if (json === undefined || typeof base !== "string") {
    return { error: "Không đọc được danh sách chất liệu, tải lại trang rồi thử lại." };
  }
  const problem = mediumsProblem(json);
  if (problem) return { error: problem };
  return { rows: MediumsFormSchema.parse(json), base: base || null };
}

/** Reads the medium to delete (`id` in the form), or null when it is not an id. */
export function readMediumId(form: FormData): string | null {
  const id = MediumIdSchema.safeParse(form.get("id"));
  return id.success ? id.data : null;
}

/** Whether any work or student's edit uses a medium (`counts` from ./read.ts), so it cannot be deleted. Unknown: yes. */
export function inUse(counts: { works: number; edits: number } | undefined): boolean {
  return !counts || counts.works + counts.edits > 0;
}

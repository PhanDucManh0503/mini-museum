import { z } from "zod";
import { NOTICE_MAX, type SiteSettings } from "@/lib/settings/site";

/**
 * The settings as /admin/settings edits them (P3.14): the texts as typed, the numbers as their fields hold them. Match
 * the checks on `site_settings` and admin_save_settings() in supabase/schema.sql (and SiteSettingsSchema).
 */
export type SettingsDraft = {
  accepting: boolean;
  notice: string;
  noticeEn: string;
  submissionsPerDay: string;
  aiBudgetUsd: string;
};

export const PER_DAY = { min: 1, max: 100 } as const;
export const BUDGET_MAX = 100;

const notice = (what: string) => z.string().trim().max(NOTICE_MAX, `${what} dài quá ${NOTICE_MAX} ký tự.`);
const PER_DAY_MESSAGE = `Số tranh mỗi ngày là số nguyên từ ${PER_DAY.min} đến ${PER_DAY.max}.`;
const BUDGET_MESSAGE = `Ngân sách AI là số USD từ 0 đến ${BUDGET_MAX}, tối đa 2 chữ số sau dấu chấm (vd. 7.5).`;

const DraftSchema = z
  .object({
    accepting: z.boolean(),
    notice: notice("Lời báo"),
    noticeEn: notice("Lời báo tiếng Anh"),
    submissionsPerDay: z
      .string()
      .trim()
      .regex(/^\d{1,3}$/, PER_DAY_MESSAGE)
      .transform(Number)
      .pipe(z.number().min(PER_DAY.min, PER_DAY_MESSAGE).max(PER_DAY.max, PER_DAY_MESSAGE)),
    aiBudgetUsd: z
      .string()
      .trim()
      .regex(/^\d{1,3}(\.\d{1,2})?$/, BUDGET_MESSAGE)
      .transform(Number)
      .pipe(z.number().max(BUDGET_MAX, BUDGET_MESSAGE)),
  })
  // Students see the English notice only next to a Vietnamese one (noticeText()).
  .refine((d) => d.notice !== "" || d.noticeEn === "", { message: "Có lời báo tiếng Anh thì cần cả tiếng Việt." });

/** The settings as the page starts editing them. */
export function toDraft(settings: SiteSettings): SettingsDraft {
  return {
    accepting: settings.accepting,
    notice: settings.notice ?? "",
    noticeEn: settings.noticeEn ?? "",
    submissionsPerDay: String(settings.submissionsPerDay),
    aiBudgetUsd: String(settings.aiBudgetUsd),
  };
}

/** The draft as settings to save (an empty notice is none), or the first problem in words for the admin. */
export function fromDraft(draft: SettingsDraft): { error: string } | { settings: SiteSettings } {
  const parsed = DraftSchema.safeParse(draft);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  return {
    settings: {
      accepting: d.accepting,
      ...(d.notice && { notice: d.notice }),
      ...(d.noticeEn && { noticeEn: d.noticeEn }),
      submissionsPerDay: d.submissionsPerDay,
      aiBudgetUsd: d.aiBudgetUsd,
    },
  };
}

/** The same settings always give the same text: the page compares it with the saved one to know what is not saved. */
export function draftKey(draft: SettingsDraft): string {
  const read = fromDraft(draft);
  if ("settings" in read) return JSON.stringify(read.settings);
  return JSON.stringify([draft.accepting, draft.notice.trim(), draft.noticeEn.trim(), draft.submissionsPerDay,
    draft.aiBudgetUsd]);
}

/**
 * Reads the save form: `accepting` (a checkbox, "on" when ticked), `notice`, `notice_en`, `submissions_per_day`,
 * `ai_budget_usd`, and `base`, when the settings the page was opened with last changed. The first problem, in words
 * for the admin, or what to save.
 */
export function readSettingsForm(form: FormData): { error: string } | { settings: SiteSettings; base: string } {
  const text = (name: string) => form.get(name);
  const fields = ["notice", "notice_en", "submissions_per_day", "ai_budget_usd", "base"].map(text);
  if (fields.some((f) => typeof f !== "string") || !text("base")) {
    return { error: "Không đọc được cài đặt, tải lại trang rồi thử lại." };
  }
  const [noticeVi, noticeEn, perDay, budget, base] = fields as string[];
  const read = fromDraft({
    accepting: text("accepting") === "on",
    notice: noticeVi,
    noticeEn,
    submissionsPerDay: perDay,
    aiBudgetUsd: budget,
  });
  return "error" in read ? read : { settings: read.settings, base };
}

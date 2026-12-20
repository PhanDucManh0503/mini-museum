/**
 * What admins set for the whole site on /admin/settings (P3.14), kept in the one-row `site_settings` table
 * (supabase/schema.sql): whether students may send new works and edits, a notice shown where they post, how many works
 * one student may send in a rolling day, and the monthly AI budget the statistics compare spending with. Pages read
 * them with repository.getSiteSettings() (cached); the server's checks read them fresh (./read.ts).
 */
import { z } from "zod";
import type { Text } from "@/lib/i18n/lang";

export const NOTICE_MAX = 300;

export const SiteSettingsSchema = z.object({
  accepting: z.boolean(),
  notice: z.string().trim().min(1).max(NOTICE_MAX).optional(),
  noticeEn: z.string().trim().min(1).max(NOTICE_MAX).optional(),
  submissionsPerDay: z.number().int().min(1).max(100),
  aiBudgetUsd: z.number().min(0).max(100),
});
export type SiteSettings = z.infer<typeof SiteSettingsSchema>;

/**
 * The settings without Supabase (the sample exhibition), and those the table starts with: the values the code used
 * before they became settings (site-settings.test.ts keeps them the same as schema.sql's defaults).
 */
export const DEFAULT_SETTINGS: SiteSettings = { accepting: true, submissionsPerDay: 10, aiBudgetUsd: 5 };

const SettingsRowSchema = z.object({
  accepting: z.boolean(),
  notice: z.string().nullable(),
  notice_en: z.string().nullable(),
  submissions_per_day: z.number(),
  // numeric(6, 2): PostgREST may send it as a string.
  ai_budget_usd: z.coerce.number(),
  updated_at: z.string(),
});

export const SETTINGS_COLUMNS = "accepting, notice, notice_en, submissions_per_day, ai_budget_usd, updated_at";

/** The table's row as settings, with when it last changed; null when it does not fit. */
export function readSettingsRow(row: unknown): { settings: SiteSettings; updatedAt: string } | null {
  const r = SettingsRowSchema.safeParse(row);
  if (!r.success) return null;
  const settings = SiteSettingsSchema.safeParse({
    accepting: r.data.accepting,
    notice: r.data.notice ?? undefined,
    noticeEn: r.data.notice_en ?? undefined,
    submissionsPerDay: r.data.submissions_per_day,
    aiBudgetUsd: r.data.ai_budget_usd,
  });
  return settings.success ? { settings: settings.data, updatedAt: r.data.updated_at } : null;
}

/** The notice for students in both interface languages (the Vietnamese one when there is no English one); none. */
export function noticeText(settings: SiteSettings): Text | undefined {
  if (!settings.notice) return undefined;
  return { vi: settings.notice, en: settings.noticeEn ?? settings.notice };
}

/** Why a student cannot send a work or an edit now. */
export const CLOSED_MESSAGE = "Triển lãm đang tạm ngưng nhận tranh. Em quay lại sau nhé.";

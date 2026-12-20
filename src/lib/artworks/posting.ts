import "server-only";
import { needsRulesConsent, RULES_REFUSAL } from "@/lib/auth/rules-consent";
import { getCurrentProfile, type Profile } from "@/lib/auth/session";
import { fetchSiteSettings } from "@/lib/settings/read";
import { CLOSED_MESSAGE } from "@/lib/settings/site";
import { adminSupabase } from "@/lib/supabase/admin";
import { mayChooseMedium } from "./mediums";
import { listMediums, listSections } from "./repository";
import { mayChooseSection } from "./sections";
import { makeThumbnail, thumbPath } from "./thumbnail";

/** What posting (actions.ts, P2.4) and editing (edit-actions.ts, P2.6) share. Server only. */

export const ORIGINALS_BUCKET = "originals";
export const TRY_LATER = "Chưa gửi được, em thử lại sau ít phút nhé.";

export type AdminClient = NonNullable<ReturnType<typeof adminSupabase>>;

/**
 * The student only sees TRY_LATER; the real reason goes to the server log (the `npm run dev` terminal, Vercel's
 * logs). Only the step and Supabase's error: no ids, paths or form text, which could identify a child.
 */
export function failed(step: string, error?: { message: string; code?: string } | null): { error: string } {
  console.error(`[submit] ${step} failed`, error ? `${error.code ?? ""} ${error.message}`.trim() : "");
  return { error: TRY_LATER };
}

/**
 * Why `profile` may not start something now (posting, an edit, the AI's suggestion), or null: new rules to accept
 * first (P2.2, rules-consent.ts), or new works and edits turned off on /admin/settings (P3.14). The settings are read
 * fresh, so turning off holds from the next request; a failed read refuses too (TRY_LATER), so a closed site never
 * opens by accident. A work already uploading is let through.
 */
export async function postingRefusal(profile: Profile): Promise<{ error: string } | null> {
  if (needsRulesConsent(profile)) return { error: RULES_REFUSAL };
  try {
    return (await fetchSiteSettings()).accepting ? null : { error: CLOSED_MESSAGE };
  } catch (error) {
    return failed("settings", error instanceof Error ? error : null);
  }
}

/**
 * Whether a work may go in section `theme` (DB.11): one open to new works, or `current`, the section the work is
 * already in (it may have closed since). The form offers only those; this stops a stale form or a crafted request.
 */
export async function sectionRefusal(theme: string, current?: string): Promise<{ error: string } | null> {
  if (mayChooseSection(await listSections(), theme, { current })) return null;
  return { error: "Khu này đang không nhận tranh mới. Em tải lại trang rồi chọn khu khác nhé." };
}

/**
 * The same for the medium (P3.14): none, one open to new works, or `current`, the work's own (it may have closed
 * since). An id the list does not have is refused too.
 */
export async function mediumRefusal(medium: string | undefined, current?: string): Promise<{ error: string } | null> {
  if (medium === undefined || mayChooseMedium(await listMediums(), medium, { current })) return null;
  return { error: "Chất liệu này đang không nhận tranh mới. Em tải lại trang rồi chọn chất liệu khác nhé." };
}

/** The account may post or edit only once a teacher has confirmed it (D5). */
export async function poster(): Promise<{ profile: Profile } | { error: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Em cần đăng nhập lại rồi gửi tranh." };
  if (profile.status === "pending") return { error: "Tài khoản của em đang chờ giáo viên xác nhận nên chưa đăng được tranh." };
  if (profile.status === "locked") return { error: "Tài khoản đang bị khoá nên chưa đăng được tranh." };
  return { profile };
}

/**
 * Makes the small picture for "Tác phẩm của tôi" (P2.5) next to `originalPath`, replacing any earlier one. Not worth
 * failing a submission over: the list then shows "no preview".
 */
export async function storeThumbnail(admin: AdminClient, originalPath: string, bytes: Uint8Array): Promise<void> {
  try {
    const thumb = await makeThumbnail(bytes);
    const { error } = await admin.storage
      .from(ORIGINALS_BUCKET)
      .upload(thumbPath(originalPath), thumb, { contentType: "image/webp", upsert: true });
    if (error) failed("thumbnail: upload", error);
  } catch (e) {
    failed("thumbnail: make", e instanceof Error ? e : null);
  }
}

"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin/access";
import { REVIEW_NOTE_MAX } from "@/lib/admin/review/form";
import { manageWork } from "@/lib/admin/works/apply";
import { NUMBERS_MOVED } from "@/lib/admin/works/form";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { ArtworkCodeSchema } from "@/lib/artworks/schema";
import { serverSupabase } from "@/lib/supabase/server";

export type ResolveState = { error?: string; done?: string };

const ResolveSchema = z.object({
  code: ArtworkCodeSchema,
  /** The newest report the page showed (ReportedWork.lastAt), as the database gave it: later ones stay open. */
  seen: z.iso.datetime({ offset: true, message: "Tải lại trang rồi thử lại." }),
  /** Ticked: hide the work (a posted one, on show) before closing its reports. */
  hide: z.literal("on").optional(),
  artworkId: z.uuid().optional(),
  note: z
    .string()
    .trim()
    .max(REVIEW_NOTE_MAX, { message: `Lý do tối đa ${REVIEW_NOTE_MAX} ký tự.` })
    .optional()
    .transform((s) => s || undefined),
});

const NOT_ADMIN = "Chỉ tài khoản admin mới xử lý được báo cáo.";
/** PostgREST knows no function with these arguments. */
const MISSING_FUNCTION = "PGRST202";

/**
 * Closes a work's open reports (P3.8), hiding the work first when the admin ticked it; reports sent after the page was
 * opened stay open. Hiding is the same change as on /admin/artworks (P3.4): the database takes the work off show, then
 * its public pictures go. Both run as the admin, and the database checks again (admin_set_artwork_status,
 * admin_resolve_reports in supabase/schema.sql).
 */
export async function resolveReports(_: ResolveState, form: FormData): Promise<ResolveState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const fields = Object.fromEntries(
    ["code", "seen", "hide", "artworkId", "note"].flatMap((k) => {
      const v = form.get(k);
      return typeof v === "string" && v !== "" ? [[k, v]] : [];
    }),
  );
  const parsed = ResolveSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { code, seen, hide, artworkId, note } = parsed.data;
  if (hide && !artworkId) return { error: "Tranh này không ẩn được ở đây." };

  const supabase = await serverSupabase();
  if (!supabase) return { error: "Chưa lưu được, thử lại sau ít phút." };

  if (hide && artworkId) {
    const hidden = await manageWork(supabase, { op: "hide", artworkId, note });
    if (!hidden.ok) {
      if (hidden.reason === "not_allowed") return { error: NOT_ADMIN };
      if (hidden.reason === "stale") return { error: "Tranh vừa đổi trạng thái (có thể đã bị ẩn). Tải lại trang để xem." };
      console.error(`[reports] hide: ${hidden.step} failed`, hidden.error ?? "");
      return { error: "Chưa ẩn được tranh, thử lại sau ít phút." };
    }
    publicPagesChanged();
  }

  let { error } = await supabase.rpc("admin_resolve_reports", { work_code: code, seen_until: seen });
  // Before schema.sql has run again (minutes, after a deploy) the function takes the code only.
  if (error?.code === MISSING_FUNCTION) {
    ({ error } = await supabase.rpc("admin_resolve_reports", { work_code: code }));
  }
  if (error) {
    if (error.code === "42501") return { error: NOT_ADMIN };
    if (error.code === "P0002") return { error: "Báo cáo của tranh này vừa được xử lý. Tải lại trang để xem." };
    if (error.code === "P0004") {
      const newer = "Vừa có báo cáo mới sau khi trang được mở. Tải lại trang để xem rồi xử lý.";
      return { error: hide ? `Đã ẩn tranh. ${newer}` : newer };
    }
    console.error("[reports] resolve failed", error.code ?? "", error.message);
    return { error: hide ? "Đã ẩn tranh nhưng chưa đóng được báo cáo, thử lại." : "Chưa lưu được, thử lại sau ít phút." };
  }
  refresh();
  return { done: hide ? `Đã ẩn tranh và đánh dấu báo cáo đã xử lý. ${NUMBERS_MOVED}` : "Đã đánh dấu báo cáo đã xử lý." };
}

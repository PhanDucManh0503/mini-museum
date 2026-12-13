"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin/access";
import { REVIEW_NOTE_MAX } from "@/lib/admin/review/form";
import { manageWork } from "@/lib/admin/works/apply";
import { ARTWORKS_CACHE_TAG } from "@/lib/artworks/repository";
import { ArtworkCodeSchema } from "@/lib/artworks/schema";
import { serverSupabase } from "@/lib/supabase/server";

export type ResolveState = { error?: string; done?: string };

const ResolveSchema = z.object({
  code: ArtworkCodeSchema,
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

/**
 * Closes a work's open reports (P3.8), hiding the work first when the admin ticked it. Hiding is the same change as
 * on /admin/artworks (P3.4): the database takes the work off show, then its public pictures go. Both run as the admin,
 * and the database checks again (admin_set_artwork_status, admin_resolve_reports in supabase/schema.sql).
 */
export async function resolveReports(_: ResolveState, form: FormData): Promise<ResolveState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const fields = Object.fromEntries(
    ["code", "hide", "artworkId", "note"].flatMap((k) => {
      const v = form.get(k);
      return typeof v === "string" && v !== "" ? [[k, v]] : [];
    }),
  );
  const parsed = ResolveSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { code, hide, artworkId, note } = parsed.data;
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
    updateTag(ARTWORKS_CACHE_TAG);
  }

  const { error } = await supabase.rpc("admin_resolve_reports", { work_code: code });
  if (error) {
    if (error.code === "42501") return { error: NOT_ADMIN };
    if (error.code === "P0002") return { error: "Báo cáo của tranh này vừa được xử lý. Tải lại trang để xem." };
    console.error("[reports] resolve failed", error.code ?? "", error.message);
    return { error: hide ? "Đã ẩn tranh nhưng chưa đóng được báo cáo, thử lại." : "Chưa lưu được, thử lại sau ít phút." };
  }
  refresh();
  return { done: hide ? "Đã ẩn tranh và đánh dấu báo cáo đã xử lý." : "Đã đánh dấu báo cáo đã xử lý." };
}

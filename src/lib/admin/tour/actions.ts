"use server";

import { refresh, updateTag } from "next/cache";
import { ARTWORKS_CACHE_TAG } from "@/lib/artworks/repository";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin/access";
import { saveTour, type SaveTourResult } from "./apply";
import { readTourForm } from "./form";

export type TourState = { error?: string; saved?: string };

const NOT_ADMIN = "Chỉ tài khoản admin mới sửa được tour.";

/** Saves the tour from /admin/tour (P3.6). See ./apply.ts. */
export async function saveTourAction(_: TourState, form: FormData): Promise<TourState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readTourForm(form);
  if ("error" in read) return read;

  const supabase = await serverSupabase();
  const result: SaveTourResult = supabase
    ? await saveTour(supabase, read.tour, read.base)
    : { ok: false, reason: "failed", error: "Supabase is not configured" };
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        error:
          "Tour vừa được người khác lưu nên chưa lưu bản này. Chép lại lời dẫn vừa viết nếu cần, rồi tải lại " +
          "trang để sửa tiếp trên bản mới.",
      };
    }
    if (result.reason === "invalid") return { error: "Tour có chỗ chưa hợp lệ, kiểm tra lại các điểm dừng." };
    console.error("[tour] save failed", result.error);
    return { error: "Chưa lưu được, thử lại sau ít phút." };
  }

  // The tour shows on public pages: /tour, the exhibition's order, the printed labels' numbers and the 3D room.
  updateTag(ARTWORKS_CACHE_TAG);
  refresh();
  return { saved: "Đã lưu tour. Trang tour, số trên nhãn và thứ tự trong phòng 3D đã cập nhật." };
}

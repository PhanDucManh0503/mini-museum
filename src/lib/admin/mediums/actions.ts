"use server";

import { refresh } from "next/cache";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin/access";
import { deleteMedium, saveMediums } from "./apply";
import { readMediumId, readMediumsForm } from "./form";

/** An action's answer: an error to fix, or what was done. `stale`: the list changed meanwhile, the page must reload. */
export type MediumsState = { error?: string; saved?: string; stale?: boolean };

const NOT_ADMIN = "Chỉ tài khoản admin mới sửa được các chất liệu.";
const NO_SUPABASE = "Supabase is not configured";
const FAILED = "Chưa làm được, thử lại sau ít phút.";
const GONE = "Chất liệu này không còn nữa, có thể người khác vừa xoá. Tải lại trang để xem danh sách mới.";

/** The mediums change the gallery's filter, the works' pages, the posting form and the AI's prompt. */
function mediumsChanged(): void {
  publicPagesChanged();
  refresh();
}

/** Saves the whole list from /admin/mediums (P3.14). See ./apply.ts. */
export async function saveMediumsAction(_: MediumsState, form: FormData): Promise<MediumsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readMediumsForm(form);
  if ("error" in read) return read;

  const supabase = await serverSupabase();
  const result = supabase
    ? await saveMediums(supabase, read.rows, read.base)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        stale: true,
        error:
          "Danh sách chất liệu vừa được người khác thay đổi nên chưa lưu bản này. Ghi lại phần vừa sửa nếu cần, rồi " +
          "tải lại trang để sửa tiếp trên bản mới.",
      };
    }
    if (result.reason === "invalid") {
      return { error: "Danh sách chất liệu có chỗ chưa hợp lệ, kiểm tra lại từng chất liệu." };
    }
    console.error("[mediums] save failed", result.error);
    return { error: FAILED };
  }
  mediumsChanged();
  return { saved: "Đã lưu các chất liệu. Form đăng tranh, bộ lọc triển lãm và trang tranh đã cập nhật." };
}

/** Deletes a medium no work uses (`id` in the form). */
export async function deleteMediumAction(_: MediumsState, form: FormData): Promise<MediumsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const id = readMediumId(form);
  if (!id) return { error: GONE };

  const supabase = await serverSupabase();
  const result = supabase
    ? await deleteMedium(supabase, id)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "missing") return { error: GONE };
    if (result.reason === "in_use") {
      return {
        error:
          "Có tranh hoặc bản sửa dùng chất liệu này (có thể học sinh vừa đăng) nên không xoá được. Bỏ chọn “Nhận " +
          "tranh mới” để học sinh không chọn nó nữa.",
      };
    }
    console.error("[mediums] delete failed", result.error);
    return { error: FAILED };
  }
  mediumsChanged();
  return { saved: "Đã xoá chất liệu." };
}

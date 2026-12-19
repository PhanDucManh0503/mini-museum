"use server";

import { refresh } from "next/cache";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { SectionIdSchema } from "@/lib/artworks/sections";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin/access";
import { deleteSection, moveSectionWorks, saveSections } from "./apply";
import { readSectionsForm } from "./form";

export type SectionsState = { error?: string; saved?: string };

const NOT_ADMIN = "Chỉ tài khoản admin mới sửa được các khu.";
const NO_SUPABASE = "Supabase is not configured";
const FAILED = "Chưa làm được, thử lại sau ít phút.";
const GONE = "Khu này không còn nữa, có thể người khác vừa xoá. Tải lại trang để xem danh sách mới.";

/** The section list changes the gallery's filters, the posting form, the 3D rooms and the printed room codes. */
function sectionsChanged(): void {
  publicPagesChanged();
  refresh();
}

/** Saves the whole list from /admin/themes (DB.11). See ./apply.ts. */
export async function saveSectionsAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readSectionsForm(form);
  if ("error" in read) return read;

  const supabase = await serverSupabase();
  const result = supabase
    ? await saveSections(supabase, read.rows, read.base)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        error:
          "Danh sách khu vừa được người khác thay đổi nên chưa lưu bản này. Ghi lại phần vừa sửa nếu cần, rồi tải " +
          "lại trang để sửa tiếp trên bản mới.",
      };
    }
    if (result.reason === "invalid") return { error: "Danh sách khu có chỗ chưa hợp lệ, kiểm tra lại từng khu." };
    console.error("[themes] save failed", result.error);
    return { error: FAILED };
  }
  sectionsChanged();
  return { saved: "Đã lưu các khu. Trang triển lãm, form đăng tranh và phòng 3D đã cập nhật." };
}

/** Moves every work of one section to another (`from`, `to` in the form). */
export async function moveSectionWorksAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const from = SectionIdSchema.safeParse(form.get("from"));
  const to = SectionIdSchema.safeParse(form.get("to"));
  if (!from.success || !to.success || from.data === to.data) return { error: "Chọn khu muốn chuyển tranh sang." };

  const supabase = await serverSupabase();
  const result = supabase
    ? await moveSectionWorks(supabase, from.data, to.data)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "missing") return { error: GONE };
    console.error("[themes] move failed", result.error);
    return { error: FAILED };
  }
  sectionsChanged();
  return { saved: `Đã chuyển ${result.moved} tranh sang khu mới.` };
}

/** Deletes a section with no works (`id` in the form). */
export async function deleteSectionAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const id = SectionIdSchema.safeParse(form.get("id"));
  if (!id.success) return { error: GONE };

  const supabase = await serverSupabase();
  const result = supabase
    ? await deleteSection(supabase, id.data)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "missing") return { error: GONE };
    if (result.reason === "has_works") {
      return { error: "Khu còn tranh (có thể học sinh vừa đăng). Chuyển hết tranh sang khu khác rồi xoá." };
    }
    if (result.reason === "last_open") {
      return { error: "Đây là khu duy nhất đang nhận tranh mới. Mở nhận tranh ở một khu khác trước khi xoá." };
    }
    console.error("[themes] delete failed", result.error);
    return { error: FAILED };
  }
  sectionsChanged();
  return { saved: "Đã xoá khu." };
}

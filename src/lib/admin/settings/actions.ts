"use server";

import { refresh } from "next/cache";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin/access";
import { saveSettings } from "./apply";
import { readSettingsForm } from "./form";

/** An action's answer: an error to fix, or what was done. `stale`: the settings changed meanwhile, reload the page. */
export type SettingsState = { error?: string; saved?: string; stale?: boolean };

const NOT_ADMIN = "Chỉ tài khoản admin mới đổi được cài đặt.";

/** Saves /admin/settings (P3.14). See ./apply.ts. */
export async function saveSettingsAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readSettingsForm(form);
  if ("error" in read) return read;

  const supabase = await serverSupabase();
  const result = supabase
    ? await saveSettings(supabase, read.settings, read.base)
    : ({ ok: false, reason: "failed", error: "Supabase is not configured" } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        stale: true,
        error:
          "Cài đặt vừa được người khác thay đổi nên chưa lưu bản này. Ghi lại phần vừa sửa nếu cần, rồi tải lại " +
          "trang để sửa tiếp trên bản mới.",
      };
    }
    if (result.reason === "invalid") return { error: "Cài đặt có chỗ chưa hợp lệ, kiểm tra lại từng ô." };
    console.error("[settings] save failed", result.error);
    return { error: "Chưa lưu được, thử lại sau ít phút." };
  }
  // The posting and edit pages show the notice and the form from the cached settings; the statistics, the budget.
  publicPagesChanged();
  refresh();
  return { saved: "Đã lưu cài đặt. Trang đăng tranh và trang thống kê đã cập nhật." };
}

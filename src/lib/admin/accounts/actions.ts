"use server";

import { refresh } from "next/cache";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { adminSupabase } from "@/lib/supabase/admin";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin/access";
import {
  CHANGES_PUBLIC_PAGES,
  DELETED_FILES_LEFT,
  HALF_DELETED,
  LOCKED_PICTURES_LEFT,
  OP_DONE,
  OP_STALE,
  readAccountOp,
  type AccountOpName,
} from "./form";
import { manageAccount, type ManageResult } from "./apply";

export type AccountState = { error?: string; done?: { op: AccountOpName; message: string } };

/** One change to an account from /admin/accounts (P3.5). See ./apply.ts for who may do what. */
export async function changeAccount(_: AccountState, form: FormData): Promise<AccountState> {
  const admin = await currentAdmin();
  if (!admin) return { error: "Chỉ tài khoản admin mới đổi được tài khoản." };
  const read = readAccountOp(form);
  if ("error" in read) return read;
  const { op } = read;

  const supabase = await serverSupabase();
  const result: ManageResult = supabase
    ? await manageAccount(supabase, op.op === "delete" ? adminSupabase() : null, op, admin.id)
    : { ok: false, reason: "failed", step: "Supabase is not configured" };

  if (!result.ok) {
    switch (result.reason) {
      case "not_allowed":
        return { error: "Bạn không đổi được tài khoản này (tài khoản admin chỉ người giữ quyền cao nhất đổi được)." };
      case "stale":
        return { error: `${OP_STALE[op.op]} Tải lại trang để xem.` };
      case "changed":
        return { error: "Em ấy vừa đổi tên hoặc lời giới thiệu xin duyệt. Tải lại trang, đọc bản mới rồi quyết định." };
      case "wrong_name":
        return { error: "Tên gõ vào chưa khớp tên hiển thị của tài khoản, nên chưa xoá gì." };
      case "no_secret_key":
        return { error: "Máy chủ chưa có SUPABASE_SECRET_KEY nên chưa xoá được tài khoản." };
      case "half_deleted":
        console.error(`[accounts] delete: ${result.step} failed half-way`, result.error ?? "");
        // Locked: its works are off the site, and the page must show that.
        publicPagesChanged();
        refresh();
        return { error: HALF_DELETED };
      case "failed":
        // The admin sees a short message; the reason goes to the server log, without ids or names.
        console.error(`[accounts] ${op.op}: ${result.step} failed`, result.error ?? "");
        return { error: "Chưa lưu được, thử lại sau ít phút." };
    }
  }

  if (CHANGES_PUBLIC_PAGES.has(op.op)) publicPagesChanged();
  refresh();
  const left = op.op === "delete" ? DELETED_FILES_LEFT : LOCKED_PICTURES_LEFT;
  return { done: { op: op.op, message: result.picturesLeft ? left : OP_DONE[op.op] } };
}

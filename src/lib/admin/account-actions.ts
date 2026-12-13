"use server";

import { refresh, updateTag } from "next/cache";
import { ARTWORKS_CACHE_TAG } from "@/lib/artworks/repository";
import { adminSupabase } from "@/lib/supabase/admin";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "./access";
import { CHANGES_PUBLIC_PAGES, OP_DONE, OP_STALE, readAccountOp, type AccountOpName } from "./account-ops";
import { manageAccount, type ManageResult } from "./manage-account";

export type AccountState = { error?: string; done?: { op: AccountOpName; message: string } };

/** One change to an account from /admin/accounts (P3.5). See ./manage-account.ts for who may do what. */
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
      case "wrong_name":
        return { error: "Tên gõ vào chưa khớp tên hiển thị của tài khoản, nên chưa xoá gì." };
      case "no_secret_key":
        return { error: "Máy chủ chưa có SUPABASE_SECRET_KEY nên chưa xoá được tài khoản." };
      case "failed":
        // The admin sees a short message; the reason goes to the server log, without ids or names.
        console.error(`[accounts] ${op.op}: ${result.step} failed`, result.error ?? "");
        return { error: "Chưa lưu được, thử lại sau ít phút." };
    }
  }

  if (CHANGES_PUBLIC_PAGES.has(op.op)) updateTag(ARTWORKS_CACHE_TAG);
  refresh();
  return { done: { op: op.op, message: OP_DONE[op.op] } };
}

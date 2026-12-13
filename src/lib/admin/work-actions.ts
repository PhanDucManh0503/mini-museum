"use server";

import { refresh, updateTag } from "next/cache";
import { ARTWORKS_CACHE_TAG } from "@/lib/artworks/repository";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "./access";
import { manageWork, type WorkResult } from "./manage-work";
import { readWorkOp, WORK_DONE, WORK_STALE, type WorkOpName } from "./work-ops";

export type WorkState = { error?: string; done?: { op: WorkOpName; code: string; message: string } };

/** One change to a posted work from /admin/artworks (P3.4). See ./manage-work.ts. */
export async function changeWork(_: WorkState, form: FormData): Promise<WorkState> {
  if (!(await currentAdmin())) return { error: "Chỉ tài khoản admin mới đổi được tranh." };
  const read = readWorkOp(form);
  if ("error" in read) return read;
  const { op } = read;

  const supabase = await serverSupabase();
  const result: WorkResult = supabase
    ? await manageWork(supabase, op)
    : { ok: false, reason: "failed", step: "Supabase is not configured" };
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: "Chỉ tài khoản admin mới đổi được tranh." };
    if (result.reason === "stale") return { error: `${WORK_STALE[op.op]} Tải lại trang để xem.` };
    // The admin sees a short message; the reason goes to the server log, without ids or texts.
    console.error(`[works] ${op.op}: ${result.step} failed`, result.error ?? "");
    return { error: "Chưa lưu được, thử lại sau ít phút." };
  }

  // Every change here shows on public pages (the exhibition, the work's page, the 3D room).
  updateTag(ARTWORKS_CACHE_TAG);
  refresh();
  return { done: { op: op.op, code: result.code, message: WORK_DONE[op.op] } };
}

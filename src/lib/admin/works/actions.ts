"use server";

import { refresh } from "next/cache";
import { mayChooseMedium } from "@/lib/artworks/mediums";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { deleteRemovedFiles, type RemovedWork } from "@/lib/artworks/removed-files";
import { listMediums } from "@/lib/artworks/repository";
import { adminSupabase } from "@/lib/supabase/admin";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin/access";
import { manageWork, type WorkResult } from "./apply";
import { readWorkOp, REMOVED_FILES_LEFT, SHOWN_WHILE_LOCKED, WORK_DONE, WORK_STALE, type WorkOpName } from "./form";

export type WorkState = { error?: string; done?: { op: WorkOpName; code: string; message: string } };

/** One change to a posted work from /admin/artworks (P3.4). See ./apply.ts. */
export async function changeWork(_: WorkState, form: FormData): Promise<WorkState> {
  if (!(await currentAdmin())) return { error: "Chỉ tài khoản admin mới đổi được tranh." };
  const read = readWorkOp(form);
  if ("error" in read) return read;
  const { op } = read;
  // Admins may use a closed medium (P3.14), not one the list does not have.
  if (op.op === "edit" && op.medium && !mayChooseMedium(await listMediums(), op.medium, { admin: true })) {
    return { error: "Chất liệu này không còn trong danh sách. Tải lại trang rồi chọn lại." };
  }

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

  const filesLeft = op.op === "remove" && !(await removedFilesGone(op.artworkId));

  // Every change here shows on public pages (the exhibition, the work's page, the 3D room).
  publicPagesChanged();
  refresh();
  const message = filesLeft ? REMOVED_FILES_LEFT : result.ownerLocked ? SHOWN_WHILE_LOCKED : WORK_DONE[op.op];
  return { done: { op: op.op, code: result.code, message } };
}

/**
 * Deletes a removed work's files, the private ones included, once the database has recorded the removal. When some
 * stay, the removal stands and the daily cron deletes them (src/lib/artworks/removed-files.ts).
 */
async function removedFilesGone(artworkId: string): Promise<boolean> {
  const secret = adminSupabase();
  if (!secret) {
    console.error("[works] removed work's files not deleted: SUPABASE_SECRET_KEY is not set");
    return false;
  }
  const { data, error } = await secret
    .from("artworks")
    .select("id, code, owner_id, original_path")
    .eq("id", artworkId)
    .eq("status", "removed")
    .maybeSingle<RemovedWork>();
  const problem = data ? await deleteRemovedFiles(secret, data) : (error?.message ?? "the work is not removed");
  if (problem) console.error("[works] removed work's files left behind:", problem);
  return problem === null;
}

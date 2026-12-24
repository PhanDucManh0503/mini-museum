"use server";

import { refresh } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/session";
import { adminSupabase } from "@/lib/supabase/admin";
import { serverSupabase } from "@/lib/supabase/server";
import { failed } from "./posting";
import { SELF_DELETABLE } from "./removal";
import { deleteRemovedFiles, type RemovedWork } from "./removed-files";
import { ArtworkCodeSchema } from "./schema";

/**
 * A student takes a work of theirs down (P2.7; which way for which work: removal.ts). Allowed whatever the account's
 * status: a locked account keeps the right to have its drawings removed (rules page, "xoa-du-lieu").
 */

export type RemovalResult = { error: string } | { ok: true };

const NOTHING_TO_DO = "Bức tranh này vừa đổi trạng thái. Em tải lại trang để xem nhé.";

const FILES_LEFT = "Tranh đã gỡ, nhưng ảnh chưa xoá hết. Mini Museum sẽ tự xoá nốt trong đêm nay, em không cần làm gì thêm.";

/** Asks a teacher to take down a work on show, or withdraws the request. Through the student's own session. */
export async function requestRemoval(code: string, cancel = false): Promise<RemovalResult> {
  if (!ArtworkCodeSchema.safeParse(code).success) return { error: NOTHING_TO_DO };
  const supabase = await serverSupabase();
  if (!supabase || !(await getCurrentProfile())) return { error: "Em cần đăng nhập lại." };
  const { error } = await supabase.rpc("request_artwork_removal", { work_code: code, cancel });
  if (error?.code === "P0002") return { error: NOTHING_TO_DO };
  if (error) return failed("removal: request", error);
  refresh();
  return { ok: true };
}

/**
 * Deletes a work that was never shown: marked removed, then its files, then the row (its AI check goes with it) and a
 * line in audit_log. Marked first, and only if it still has a status the student may delete, so a teacher approving it
 * at the same moment wins. When a file cannot be deleted the row stays, marked: the student is told, and the daily
 * cron deletes the rest (./removed-files.ts).
 */
export async function deleteOwnWork(code: string): Promise<RemovalResult> {
  if (!ArtworkCodeSchema.safeParse(code).success) return { error: NOTHING_TO_DO };
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Em cần đăng nhập lại." };
  const admin = adminSupabase();
  if (!admin) return failed("removal: SUPABASE_SECRET_KEY is not set");

  const { data, error } = await admin
    .from("artworks")
    .update({ status: "removed", files_due_at: new Date().toISOString() })
    .eq("code", code)
    .eq("owner_id", profile.id)
    .in("status", [...SELF_DELETABLE])
    .not("original_path", "is", null)
    .select("id, code, owner_id, original_path, submitted_at")
    .overrideTypes<(RemovedWork & { submitted_at: string | null })[], { merge: false }>();
  if (error) return failed("removal: mark removed", error);
  if (data.length === 0) return { error: NOTHING_TO_DO };

  let rowGone = false;
  const problem = await deleteRemovedFiles(admin, data[0]);
  if (problem) failed("removal: delete files", { message: problem });
  else {
    const { error: rowError } = await admin.from("artworks").delete().eq("id", data[0].id).eq("status", "removed");
    // Left for the daily cron too: the files are gone already.
    if (rowError) failed("removal: delete row", rowError);
    else rowGone = true;
  }
  // The row goes, so the line names the work by its code, and keeps when it was sent for the daily limit
  // (src/lib/limits.ts). A row that stays is counted there itself.
  const { error: logError } = await admin
    .from("audit_log")
    .insert({
      actor_id: profile.id,
      action: "delete_own_work",
      note: code,
      waiting_since: rowGone ? data[0].submitted_at : null,
    });
  if (logError) failed("removal: audit_log", logError);

  refresh();
  return problem ? { error: FILES_LEFT } : { ok: true };
}

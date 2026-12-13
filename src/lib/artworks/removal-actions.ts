"use server";

import { refresh } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/session";
import { adminSupabase } from "@/lib/supabase/admin";
import { serverSupabase } from "@/lib/supabase/server";
import { listFiles } from "@/lib/supabase/storage";
import { ORIGINALS_BUCKET, failed } from "./posting";
import { SELF_DELETABLE } from "./removal";
import { ArtworkCodeSchema } from "./schema";

/**
 * A student takes a work of theirs down (P2.7; which way for which work: removal.ts). Allowed whatever the account's
 * status: a locked account keeps the right to have its drawings removed (rules page, "xoa-du-lieu").
 */

export type RemovalResult = { error: string } | { ok: true };

const NOTHING_TO_DO = "Bức tranh này vừa đổi trạng thái. Em tải lại trang để xem nhé.";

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
 * Deletes a work that was never shown: the row (its AI check goes with it), then its files, then a line in audit_log.
 * The row first, and only if it still has a status the student may delete, so a teacher approving it at the same
 * moment wins.
 */
export async function deleteOwnWork(code: string): Promise<RemovalResult> {
  if (!ArtworkCodeSchema.safeParse(code).success) return { error: NOTHING_TO_DO };
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Em cần đăng nhập lại." };
  const admin = adminSupabase();
  if (!admin) return failed("removal: SUPABASE_SECRET_KEY is not set");

  const { data, error } = await admin
    .from("artworks")
    .delete()
    .eq("code", code)
    .eq("owner_id", profile.id)
    .in("status", [...SELF_DELETABLE])
    .not("original_path", "is", null)
    .select("id");
  if (error) return failed("removal: delete row", error);
  if (data.length === 0) return { error: NOTHING_TO_DO };

  const listed = await listFiles(admin, ORIGINALS_BUCKET, `${profile.id}/${data[0].id}`);
  if ("error" in listed) failed("removal: list files", listed.error);
  else if (listed.files.length > 0) {
    const { error: removeError } = await admin.storage.from(ORIGINALS_BUCKET).remove(listed.files);
    if (removeError) failed("removal: remove files", removeError);
  }
  // The row is gone, so the line names the work by its code.
  const { error: logError } = await admin
    .from("audit_log")
    .insert({ actor_id: profile.id, action: "delete_own_work", note: code });
  if (logError) failed("removal: audit_log", logError);

  refresh();
  return { ok: true };
}

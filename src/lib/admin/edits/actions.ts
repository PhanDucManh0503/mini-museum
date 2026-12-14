"use server";

import { refresh } from "next/cache";
import { currentAdmin } from "@/lib/admin/access";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { serverSupabase } from "@/lib/supabase/server";
import { decideEdit, type EditDecisionResult } from "./apply";
import { EDIT_DONE, editReviewSchema, type EditDecision } from "./form";
import { applyOriginalsChange } from "./originals";

export type EditReviewState = { error?: string; done?: { code: string; decision: EditDecision; message: string } };

const NOT_ADMIN = "Chỉ tài khoản admin mới duyệt được bản sửa.";

/**
 * An admin's decision on a student's edit of a work on show (P2.11), from /admin. Runs as the admin, with their own
 * session (./apply.ts); only the originals bucket, which is the server's, is tidied with the secret key after
 * (./originals.ts).
 */
export async function reviewEdit(_: EditReviewState, form: FormData): Promise<EditReviewState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const parsed = editReviewSchema.safeParse({
    artworkId: form.get("artworkId"),
    submittedAt: form.get("submittedAt"),
    decision: form.get("decision"),
    note: form.get("note") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await serverSupabase();
  const result: EditDecisionResult = supabase
    ? await decideEdit(supabase, parsed.data)
    : { ok: false, reason: "failed", step: "Supabase is not configured" };
  if (!result.ok) {
    if (result.reason === "not_admin") return { error: NOT_ADMIN };
    if (result.reason === "not_waiting") {
      return {
        error: "Bản sửa này không còn chờ duyệt (học sinh vừa gửi bản mới, hoặc admin khác vừa xử lý). Tải lại trang.",
      };
    }
    console.error(`[edits] ${result.step} failed`, result.error ?? "");
    return { error: "Chưa lưu được, thử lại sau ít phút." };
  }

  await applyOriginalsChange(result.originals);
  const { decision } = parsed.data;
  // Accepting changes the work on show; refusing leaves it as it was.
  if (decision === "accept") publicPagesChanged();
  refresh();
  return { done: { code: result.code, decision, message: EDIT_DONE[decision] } };
}

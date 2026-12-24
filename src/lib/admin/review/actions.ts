"use server";

import { refresh } from "next/cache";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin/access";
import { decide, type DecideResult } from "./apply";
import { APPROVED_WHILE_LOCKED, DONE_MESSAGE, reviewSchema, type Decision } from "./form";

export type ReviewState = {
  error?: string;
  /** `onShow`: approved, and visitors can open its page. */
  done?: { code: string; decision: Decision; message: string; onShow: boolean };
};

const NOT_ADMIN = "Chỉ tài khoản admin mới duyệt được tranh.";

/**
 * An admin's decision on a work waiting for review (P3.3), from the queue on /admin. Runs as the admin, with their
 * own session, never the secret key: see ./apply.ts.
 */
export async function reviewArtwork(_: ReviewState, form: FormData): Promise<ReviewState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const parsed = reviewSchema.safeParse({
    artworkId: form.get("artworkId"),
    seen: form.get("seen"),
    decision: form.get("decision"),
    note: form.get("note") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await serverSupabase();
  const result: DecideResult = supabase
    ? await decide(supabase, parsed.data)
    : { ok: false, reason: "failed", step: "Supabase is not configured" };
  if (!result.ok) {
    if (result.reason === "not_admin") return { error: NOT_ADMIN };
    if (result.reason === "not_waiting") {
      return { error: "Tranh này không còn chờ duyệt (có thể admin khác vừa xử lý). Tải lại trang để xem." };
    }
    if (result.reason === "changed") {
      return { error: "Học sinh vừa sửa tranh này sau khi trang được mở. Tải lại trang, xem bản mới rồi quyết định." };
    }
    // The admin sees a short message; the reason goes to the server log, without ids or texts.
    console.error(`[review] ${result.step} failed`, result.error ?? "");
    return { error: "Chưa lưu được, thử lại sau ít phút." };
  }

  // Approving puts the work in the exhibition at once; any decision takes it off the queue.
  const { decision } = parsed.data;
  if (decision === "approve") publicPagesChanged();
  refresh();
  const message = result.ownerLocked ? APPROVED_WHILE_LOCKED : DONE_MESSAGE[decision];
  return { done: { code: result.code, decision, message, onShow: decision === "approve" && !result.ownerLocked } };
}

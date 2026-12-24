"use client";

import { useActionState } from "react";
import { REVIEW_NOTE_MAX } from "@/lib/admin/review/form";
import { resolveReports, type ResolveState } from "@/lib/admin/reports/actions";
import { useActionNotice } from "../action-notices";

const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";

/**
 * Closes one work's reports (P3.8). For a posted work on show, the admin may hide it in the same step; the reason is
 * optional and the student may see it, as on /admin/artworks. Closed reports leave the list, and this card with it, so
 * the confirmation also goes to ActionNotices above the list (../action-notices.tsx). When newer reports keep the work on
 * the list, its card starts over with them (`key`, in page.tsx).
 */
export function ResolveForm({
  code,
  seen,
  title,
  artworkId,
  canHide,
}: {
  code: string;
  /** The newest report shown on the card: the server closes none sent later. */
  seen: string;
  title: string;
  artworkId: string | null;
  canHide: boolean;
}) {
  const notify = useActionNotice(`${code} ${seen}`);
  const [state, action, pending] = useActionState<ResolveState, FormData>(async (previous, form) => {
    const next = await resolveReports(previous, form);
    if (next.done) notify({ title, message: next.done });
    return next;
  }, {});

  if (state.done) {
    return (
      <p role="status" className="mt-3 rounded-lg bg-wall-deep px-3 py-2 text-sm">
        {state.done}
      </p>
    );
  }

  return (
    <form action={action} className="mt-3 space-y-2 text-sm">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="seen" value={seen} />
      {artworkId && <input type="hidden" name="artworkId" value={artworkId} />}
      {canHide && (
        <details className="group rounded-lg border border-ink/10 bg-white/50 px-3 py-2">
          <summary className="cursor-pointer font-semibold text-ink-soft group-open:text-ink">Ẩn tranh khi xử lý</summary>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" name="hide" />
            Ẩn tranh khỏi triển lãm (hiện lại được ở trang Tranh)
          </label>
          <label className="mt-2 block">
            Lý do ẩn <span className="text-ink-soft">(không bắt buộc, học sinh có thể thấy)</span>
            <textarea name="note" rows={2} maxLength={REVIEW_NOTE_MAX} className={FIELD} />
          </label>
        </details>
      )}
      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-ink/90 disabled:opacity-60"
      >
        {pending ? "Đang lưu…" : "Đánh dấu đã xử lý"}
      </button>
    </form>
  );
}

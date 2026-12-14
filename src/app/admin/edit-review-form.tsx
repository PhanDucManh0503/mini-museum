"use client";

import Link from "next/link";
import { useActionState } from "react";
import { reviewEdit, type EditReviewState } from "@/lib/admin/edits/actions";
import { REVIEW_NOTE_MAX } from "@/lib/admin/review/form";
import { useActionNotice } from "./action-notices";

/**
 * The two decisions on a student's edit of a work on show (P2.11). The note goes to the student when the edit is not
 * taken. A decision takes the edit off the list, so its confirmation also goes to ActionNotices (action-notices.tsx).
 */
export function EditReviewForm({
  artworkId,
  submittedAt,
  title,
}: {
  artworkId: string;
  submittedAt: string;
  title: string;
}) {
  const notify = useActionNotice(artworkId);
  const [state, action, pending] = useActionState<EditReviewState, FormData>(async (previous, form) => {
    const next = await reviewEdit(previous, form);
    if (next.done) notify({ title, message: next.done.message, ...pageLink(next.done) });
    return next;
  }, {});
  const noteId = `edit-note-${artworkId}`;

  if (state.done) {
    const { href, linkText } = pageLink(state.done);
    return (
      <p role="status" className="mt-4 rounded-lg bg-wall-deep px-4 py-3 text-sm">
        {state.done.message}{" "}
        {href && (
          <Link href={href} className="font-semibold text-accent underline underline-offset-2">
            {linkText}
          </Link>
        )}
      </p>
    );
  }

  return (
    <form action={action} className="mt-4" aria-label={`Duyệt bản sửa ${title}`}>
      <input type="hidden" name="artworkId" value={artworkId} />
      <input type="hidden" name="submittedAt" value={submittedAt} />
      <label htmlFor={noteId} className="text-sm font-semibold">
        Lời nhắn cho học sinh <span className="font-normal text-ink-soft">(cần khi không nhận)</span>
      </label>
      <textarea
        id={noteId}
        name="note"
        rows={2}
        maxLength={REVIEW_NOTE_MAX}
        className="mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm"
        placeholder="Vd. Ảnh mới bị lóa, em chụp lại nhé."
      />
      {state.error && (
        <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="submit"
          name="decision"
          value="accept"
          disabled={pending}
          className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60"
        >
          {pending ? "Đang lưu…" : "Duyệt bản sửa"}
        </button>
        <button
          type="submit"
          name="decision"
          value="refuse"
          disabled={pending}
          className="rounded-full border border-ink/15 px-5 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-60"
        >
          Không nhận
        </button>
      </div>
    </form>
  );
}

/** The work's page, linked from an accepted edit's confirmation. */
function pageLink(done: NonNullable<EditReviewState["done"]>): { href?: string; linkText?: string } {
  return done.decision === "accept" ? { href: `/artworks/${done.code}`, linkText: "Xem trang tranh" } : {};
}

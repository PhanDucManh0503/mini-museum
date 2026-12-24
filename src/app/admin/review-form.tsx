"use client";

import Link from "next/link";
import { useActionState } from "react";
import { reviewArtwork, type ReviewState } from "@/lib/admin/review/actions";
import { REVIEW_NOTE_MAX } from "@/lib/admin/review/form";
import { useActionNotice } from "./action-notices";

/**
 * The three decisions on one work of the queue (P3.3). The note goes to the student with "needs changes" or a refusal.
 * A decision takes the work off the queue, and this card with it, so the confirmation also goes to ActionNotices above
 * the queue (action-notices.tsx). `seen` says which copy of the work this card shows: the server decides nothing on a
 * work its student has changed since.
 */
export function ReviewForm({ artworkId, seen, title }: { artworkId: string; seen: string; title: string }) {
  const notify = useActionNotice(artworkId);
  const [state, action, pending] = useActionState<ReviewState, FormData>(async (previous, form) => {
    const next = await reviewArtwork(previous, form);
    if (next.done) notify({ title, message: next.done.message, ...pageLink(next.done) });
    return next;
  }, {});
  const noteId = `note-${artworkId}`;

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
    <form action={action} className="mt-4" aria-label={`Duyệt tranh ${title}`}>
      <input type="hidden" name="artworkId" value={artworkId} />
      <input type="hidden" name="seen" value={seen} />
      <label htmlFor={noteId} className="text-sm font-semibold">
        Lời nhắn cho học sinh <span className="font-normal text-ink-soft">(cần khi yêu cầu sửa hoặc từ chối)</span>
      </label>
      <textarea
        id={noteId}
        name="note"
        rows={2}
        maxLength={REVIEW_NOTE_MAX}
        className="mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm"
        placeholder="Vd. Em chụp lại cho thẳng và đủ sáng nhé."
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
          value="approve"
          disabled={pending}
          className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60"
        >
          {pending ? "Đang lưu…" : "Duyệt"}
        </button>
        <button
          type="submit"
          name="decision"
          value="request_changes"
          disabled={pending}
          className="rounded-full border border-ink/15 px-5 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-60"
        >
          Yêu cầu sửa
        </button>
        <button
          type="submit"
          name="decision"
          value="reject"
          disabled={pending}
          className="rounded-full border border-ink/15 px-5 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-60"
        >
          Từ chối
        </button>
      </div>
    </form>
  );
}

/** An approved work's page, linked from its confirmation once visitors can open it. */
function pageLink(done: NonNullable<ReviewState["done"]>): { href?: string; linkText?: string } {
  return done.onShow ? { href: `/artworks/${done.code}`, linkText: "Xem trang tranh" } : {};
}

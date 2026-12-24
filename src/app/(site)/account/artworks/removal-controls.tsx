"use client";

import { useState, useTransition } from "react";
import { deleteOwnWork, requestRemoval } from "@/lib/artworks/removal-actions";
import type { RemovalKind } from "@/lib/artworks/removal";

/**
 * "Xoá tranh" for a work never shown, "Xin gỡ tranh" for one on show (P2.7). Each asks once more before acting, so a
 * slip of the finger on a phone does not delete a drawing.
 */
export function RemovalControls({
  code,
  kind,
  requested,
}: {
  code: string;
  kind: Exclude<RemovalKind, "none">;
  /** A request is already waiting for a teacher. */
  requested: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ error: string } | { ok: true }>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if ("error" in result) setError(result.error);
      } catch {
        // No answer: it may have arrived, so the student looks before pressing again.
        setError("Mất mạng nên chưa biết đã gửi được chưa. Em tải lại trang để xem rồi thử lại nhé.");
      }
      setConfirming(false);
    });
  }

  const quiet = "text-sm text-ink-soft underline underline-offset-2 hover:text-ink disabled:opacity-60";
  const strong =
    "rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60";

  if (requested) {
    return (
      <div className="mt-3 text-sm">
        <p>Em đã xin gỡ tranh này. Giáo viên sẽ gỡ sớm.</p>
        <button type="button" disabled={pending} onClick={() => run(() => requestRemoval(code, true))} className={quiet}>
          Huỷ yêu cầu gỡ
        </button>
        {error && (
          <p role="alert" className="mt-1 text-danger">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3 text-sm">
      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)} className={quiet}>
          {kind === "delete" ? "Xoá tranh" : "Xin gỡ tranh"}
        </button>
      ) : (
        <div className="rounded-lg border border-ink/10 bg-white p-3">
          <p>
            {kind === "delete"
              ? "Xoá hẳn bức tranh này? Em không lấy lại được."
              : "Xin giáo viên gỡ tranh khỏi triển lãm? Sau khi gỡ, link và mã QR của tranh không mở ra tranh nữa."}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => (kind === "delete" ? deleteOwnWork(code) : requestRemoval(code)))}
              className={strong}
            >
              {pending ? "Đang gửi…" : kind === "delete" ? "Xoá tranh" : "Gửi yêu cầu"}
            </button>
            <button type="button" disabled={pending} onClick={() => setConfirming(false)} className={quiet}>
              Thôi
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

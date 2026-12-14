"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { T } from "@/components/i18n/t";
import { cancelEdit } from "@/lib/artworks/edit-actions";

const CHIP =
  "rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold transition hover:bg-white disabled:opacity-50";

/**
 * P2.11: takes back the edit of a work on show that still waits for a teacher, after asking once. Stays on the page
 * after the edit is gone, to say so; the page then shows the work as it is on show.
 */
export function CancelEdit({ code, waiting }: { code: string; waiting: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const result = await cancelEdit(code);
      if ("error" in result) return setError(result.error);
      setDone(true);
      router.refresh();
    } catch {
      setError("Chưa huỷ được. Em kiểm tra mạng rồi thử lại nhé.");
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="mt-4 rounded-lg bg-wall-deep px-4 py-3 text-sm">
        <T
          vi="Đã huỷ bản sửa. Triển lãm vẫn hiện bản đang trưng bày."
          en="Edit cancelled. The exhibition keeps showing the version on show."
        />
      </p>
    );
  }
  if (!waiting) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      {asking ? (
        <>
          <span>
            <T vi="Huỷ bản sửa đang chờ duyệt?" en="Cancel the edit waiting for review?" />
          </span>
          <button type="button" onClick={() => void cancel()} disabled={busy} className={CHIP}>
            <T vi="Có, huỷ bản sửa" en="Yes, cancel it" />
          </button>
          <button type="button" onClick={() => setAsking(false)} disabled={busy} className={CHIP}>
            <T vi="Không" en="No" />
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className={CHIP}>
          <T vi="Huỷ bản sửa" en="Cancel the edit" />
        </button>
      )}
      {error && (
        <p role="alert" className="w-full rounded-lg bg-danger-soft px-4 py-3 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

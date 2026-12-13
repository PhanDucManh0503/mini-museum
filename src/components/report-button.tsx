"use client";

import { useRef, useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { T } from "@/components/i18n/t";
import { useT } from "@/components/i18n/use-lang";
import { reportArtwork } from "@/lib/reports/actions";
import { REPORT_REASONS } from "@/lib/reports/reasons";

const BUTTON =
  "inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white/70 px-3.5 py-2 text-sm font-semibold transition hover:bg-white";

/** Works this browser reported, so it says "already reported" rather than sending the same report again. */
const STORAGE_KEY = "mm-reported";

function reportedCodes(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((c): c is string => typeof c === "string") : [];
  } catch {
    return [];
  }
}

function remember(code: string) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...reportedCodes().filter((c) => c !== code), code].slice(-50)));
  } catch {
    // Storage blocked: the server still counts a repeat as the same report.
  }
}

/**
 * "Báo cáo" under a work (P2.8): a dialog with a fixed list of reasons, no text to type. Nothing about the visitor is
 * sent or kept; this browser remembers which works it reported.
 */
export function ReportButton({ code }: { code: string }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<{ vi: string; en: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // Checked on opening, not while rendering: localStorage does not exist on the server.
  function open() {
    if (reportedCodes().includes(code)) setSent(true);
    dialog.current?.showModal();
  }

  function send() {
    if (!reason) return setError({ vi: "Bạn hãy chọn một lý do.", en: "Please pick a reason." });
    setError(null);
    startTransition(async () => {
      const result = await reportArtwork(code, reason);
      if ("error" in result) return setError(result.error);
      remember(code);
      setSent(true);
    });
  }

  return (
    <>
      <button type="button" onClick={open} className={BUTTON}>
        <Flag aria-hidden className="size-4" /> <T vi="Báo cáo" en="Report" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`report-title-${code}`}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl bg-wall p-5 text-ink shadow-xl backdrop:bg-ink/50"
      >
        <h2 id={`report-title-${code}`} className="font-display text-xl font-bold">
          <T vi="Báo cáo tranh này" en="Report this work" />
        </h2>
        {sent ? (
          <p role="status" className="mt-3">
            <T
              vi="Cảm ơn bạn đã báo. Giáo viên sẽ xem lại bức tranh này."
              en="Thank you. A teacher will take a look at this work."
            />
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm text-ink-soft">
              <T
                vi="Chọn lý do. Báo cáo không ghi tên bạn; giáo viên sẽ xem lại."
                en="Pick a reason. Reports do not carry your name; a teacher will take a look."
              />
            </p>
            <fieldset className="mt-4 space-y-2">
              <legend className="sr-only">{t("Lý do", "Reason")}</legend>
              {REPORT_REASONS.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-start gap-3 rounded-lg p-1.5 hover:bg-wall-deep">
                  <input
                    type="radio"
                    name={`reason-${code}`}
                    value={r.id}
                    checked={reason === r.id}
                    onChange={() => setReason(r.id)}
                    className="mt-1 size-4 shrink-0 accent-accent"
                  />
                  <span className="text-sm">
                    <T vi={r.vi} en={r.en} />
                  </span>
                </label>
              ))}
            </fieldset>
            {error && (
              <p role="alert" className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">
                <T vi={error.vi} en={error.en} />
              </p>
            )}
          </>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="rounded-full border border-ink/15 px-5 py-2 text-sm font-semibold transition hover:bg-wall-deep"
          >
            {sent ? <T vi="Đóng" en="Close" /> : <T vi="Thôi" en="Cancel" />}
          </button>
          {!sent && (
            <button
              type="button"
              disabled={pending}
              onClick={send}
              className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60"
            >
              {pending ? <T vi="Đang gửi…" en="Sending…" /> : <T vi="Gửi báo cáo" en="Send report" />}
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}

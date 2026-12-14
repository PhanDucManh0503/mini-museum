"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { finishEdit, saveEdit, startEdit, type EditOutcome, type EditResult } from "@/lib/artworks/edit-actions";
import { artworkDetailsSchema } from "@/lib/artworks/submission";
import { browserSupabase } from "@/lib/supabase/browser";
import { ArtworkFields, DETAIL_FIELDS, isAcceptedImage, shrinkImage, type ArtworkDefaults } from "../../artwork-fields";

type Step = "idle" | "compressing" | "uploading" | "saving";

/** What the button says for each kind of edit (editing.ts), and what the student reads once it is saved. */
const SAVE_LABEL: Record<Mode, string> = { save: "Lưu thay đổi", resubmit: "Lưu và gửi lại", propose: "Gửi bản sửa" };
const DONE: Record<EditOutcome, string> = {
  saved: "Đã lưu thay đổi.",
  resubmitted: "Đã gửi lại tranh, đang chờ giáo viên duyệt.",
  proposed: "Đã gửi bản sửa. Triển lãm vẫn hiện bản cũ tới khi giáo viên duyệt.",
};
type Mode = "save" | "resubmit" | "propose";

export function EditForm({
  code,
  mode,
  fandoms,
  defaults,
  currentImageUrl,
  aiOn = false,
}: {
  code: string;
  /** save: a work waiting for review; resubmit: one a teacher asked to change; propose: one on show (P2.11). */
  mode: Mode;
  fandoms: string[];
  defaults: ArtworkDefaults;
  currentImageUrl: string | null;
  aiOn?: boolean;
}) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Extract<EditResult, { code: string }> | null>(null);
  const busy = step !== "idle";

  const label: Record<Step, string> = {
    idle: SAVE_LABEL[mode],
    compressing: "Đang thu nhỏ ảnh…",
    uploading: "Đang tải ảnh lên…",
    saving: "Đang lưu…",
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const data = new FormData(event.currentTarget);
    const picked = data.get("image");
    const fields: Record<string, string> = Object.fromEntries(DETAIL_FIELDS.map((k) => [k, String(data.get(k) ?? "")]));
    const hasImage = picked instanceof File && picked.size > 0;

    if (hasImage && !isAcceptedImage(picked)) return setError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
    const early = artworkDetailsSchema.safeParse(fields);
    if (!early.success) return setError(early.error.issues[0].message);

    try {
      let result: EditResult;
      if (!hasImage) {
        setStep("saving");
        result = await saveEdit(code, fields);
      } else {
        setStep("compressing");
        const file = await shrinkImage(picked);
        setStep("uploading");
        const started = await startEdit(code, { ...fields, imageType: file.type, imageBytes: String(file.size) });
        if ("error" in started) return setError(started.error);
        const supabase = browserSupabase();
        if (!supabase) return setError("Chưa gửi được, em thử lại sau ít phút nhé.");
        const upload = await supabase.storage
          .from("originals")
          .uploadToSignedUrl(started.path, started.token, file, { contentType: file.type });
        if (upload.error) return setError("Ảnh chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
        setStep("saving");
        result = await finishEdit(code, fields, { path: started.path, imageType: file.type });
      }
      if ("error" in result) return setError(result.error);
      setDone(result);
    } catch {
      setError("Chưa lưu được. Em kiểm tra mạng rồi thử lại nhé.");
    } finally {
      setStep("idle");
    }
  }

  if (done) {
    return (
      <div role="status" className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <p className="font-semibold">{DONE[done.outcome]}</p>
        <Link
          href="/account/artworks"
          className="mt-5 inline-block rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
        >
          Xem tranh của em
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-8" aria-busy={busy}>
      <ArtworkFields fandoms={fandoms} defaults={defaults} currentImage={{ url: currentImageUrl }} aiOn={aiOn} />

      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60"
      >
        {label[step]}
      </button>
    </form>
  );
}

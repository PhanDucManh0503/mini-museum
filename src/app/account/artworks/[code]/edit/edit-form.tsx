"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { finishEdit, saveEdit, startEdit, type EditResult } from "@/lib/artworks/edit-actions";
import type { ProcessMode } from "@/lib/artworks/process";
import { artworkDetailsSchema } from "@/lib/artworks/submission";
import { browserSupabase } from "@/lib/supabase/browser";
import { ArtworkFields, DETAIL_FIELDS, isAcceptedImage, shrinkImage, type ArtworkDefaults } from "../../artwork-fields";
import { ProcessPhotos, uploadFrames, type ProcessPhotosHandle, type ProcessPicture } from "../../process-photos";

type Step = "idle" | "compressing" | "uploading" | "saving";

export function EditForm({
  code,
  resubmits,
  fandoms,
  defaults,
  currentImageUrl,
  original,
  processUrls,
}: {
  code: string;
  /** A work a teacher asked to change: saving sends it back for review. */
  resubmits: boolean;
  fandoms: string[];
  defaults: ArtworkDefaults;
  currentImageUrl: string | null;
  /** The current picture, which new process photos are aligned to unless a new picture is picked. */
  original: { url: string } | null;
  /** The process photos the work has now (QV.3). */
  processUrls: string[];
}) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Extract<EditResult, { code: string }> | null>(null);
  const [newPicture, setNewPicture] = useState<File | null>(null);
  // What to do with the process photos the work has: keep them, remove them, or make new ones ("replace").
  const [mode, setMode] = useState<ProcessMode>("keep");
  const process = useRef<ProcessPhotosHandle>(null);
  const busy = step !== "idle";

  // Next keeps a page we leave and shows it as it was when we come back (Activity). After a save, coming back must
  // open the form again with the work as it is now, not the "saved" message: reset when the page is hidden.
  useLayoutEffect(() => {
    if (!done) return;
    return () => {
      setDone(null);
      setNewPicture(null);
      setMode("keep");
      setError(null);
    };
  }, [done]);

  const picture = useMemo<ProcessPicture | null>(
    () => (newPicture ? { file: newPicture } : original && { url: original.url }),
    [newPicture, original],
  );
  const hasOld = processUrls.length > 0;
  // New photos are made when there are none, when the student asked to redo them, or with a new picture (which the
  // old ones no longer fit).
  const making = !hasOld || mode === "replace" || newPicture !== null;

  const label: Record<Step, string> = {
    idle: resubmits ? "Lưu và gửi lại" : "Lưu thay đổi",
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
    const details: Record<string, string> = Object.fromEntries(
      DETAIL_FIELDS.map((k) => [k, String(data.get(k) ?? "")]),
    );
    const hasImage = picked instanceof File && picked.size > 0;

    if (hasImage && !isAcceptedImage(picked)) return setError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
    const early = artworkDetailsSchema.safeParse(details);
    if (!early.success) return setError(early.error.issues[0].message);
    if (making && process.current?.busy()) return setError("Ảnh quá trình vẽ đang được căn, em đợi một chút nhé.");
    const frames = making ? (process.current?.frames() ?? []) : [];
    // No new photos: keep the old ones, unless the student removed them. A new picture drops them on the server.
    const processMode: ProcessMode = frames.length > 0 ? "replace" : mode === "clear" ? "clear" : "keep";
    const fields = { ...details, processMode, processCount: String(frames.length) };

    try {
      let result: EditResult;
      if (!hasImage && frames.length === 0) {
        setStep("saving");
        result = await saveEdit(code, fields);
      } else {
        let file: File | null = null;
        if (hasImage) {
          setStep("compressing");
          file = await shrinkImage(picked);
        }
        setStep("uploading");
        const started = await startEdit(code, {
          ...fields,
          ...(file && { imageType: file.type, imageBytes: String(file.size) }),
        });
        if ("error" in started) return setError(started.error);
        const supabase = browserSupabase();
        if (!supabase) return setError("Chưa gửi được, em thử lại sau ít phút nhé.");
        const storage = supabase.storage.from("originals");
        if (file && started.picture) {
          const upload = await storage.uploadToSignedUrl(started.picture.path, started.picture.token, file, {
            contentType: file.type,
          });
          if (upload.error) return setError("Ảnh chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
        }
        if (!(await uploadFrames(storage, started.process, frames))) {
          return setError("Ảnh quá trình vẽ chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
        }
        setStep("saving");
        result = await finishEdit(code, fields, {
          picturePath: started.picture?.path,
          imageType: file?.type,
          processPaths: started.process.map((p) => p.path),
        });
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
        <p className="font-semibold">
          {done.resubmitted ? "Đã gửi lại tranh, đang chờ giáo viên duyệt." : "Đã lưu thay đổi."}
        </p>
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
      <ArtworkFields
        fandoms={fandoms}
        defaults={defaults}
        currentImage={{ url: currentImageUrl }}
        onImageChange={setNewPicture}
      >
        {hasOld && (
          <OldProcessPhotos urls={processUrls} mode={mode} newPicture={newPicture !== null} onMode={setMode} />
        )}
        {making && <ProcessPhotos picture={picture} ref={process} />}
      </ArtworkFields>

      {error && (
        <p role="alert" className="rounded-lg bg-accent-soft px-4 py-3 text-sm text-accent">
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

/** The process photos the work already has, and what saving will do with them. */
function OldProcessPhotos({
  urls,
  mode,
  newPicture,
  onMode,
}: {
  urls: string[];
  mode: ProcessMode;
  newPicture: boolean;
  onMode: (mode: ProcessMode) => void;
}) {
  const button = "rounded-full border border-ink/15 px-3.5 py-1.5 text-sm font-semibold hover:bg-white";
  const note = newPicture
    ? "Em đã chọn ảnh tranh mới nên các ảnh này không còn khớp và sẽ bị bỏ. Em thêm lại ảnh bên dưới nhé."
    : mode === "clear"
      ? "Các ảnh này sẽ bị xoá khi em lưu."
      : mode === "replace"
        ? "Ảnh mới em thêm bên dưới sẽ thay các ảnh này. Không thêm ảnh nào thì giữ ảnh cũ."
        : "Tranh đang có các ảnh quá trình vẽ này.";

  return (
    <div className="space-y-3">
      <p className="font-semibold">Ảnh quá trình vẽ hiện có</p>
      <ol className="flex flex-wrap gap-2">
        {urls.map((url, i) => (
          <li key={url} className="size-20 overflow-hidden rounded-lg border border-ink/10 bg-wall-deep">
            {/* eslint-disable-next-line @next/next/no-img-element -- private signed link, valid an hour */}
            <img src={url} alt={`Bước ${i + 1}`} className={`size-full object-cover ${mode === "clear" || newPicture ? "opacity-40" : ""}`} />
          </li>
        ))}
      </ol>
      <p className="text-sm text-ink-soft">{note}</p>
      {!newPicture && (
        <div className="flex flex-wrap gap-2">
          {mode === "keep" ? (
            <>
              <button type="button" onClick={() => onMode("replace")} className={button}>
                Làm lại ảnh quá trình vẽ
              </button>
              <button type="button" onClick={() => onMode("clear")} className={button}>
                Xoá ảnh quá trình vẽ
              </button>
            </>
          ) : (
            <button type="button" onClick={() => onMode("keep")} className={button}>
              Giữ ảnh cũ
            </button>
          )}
        </div>
      )}
    </div>
  );
}

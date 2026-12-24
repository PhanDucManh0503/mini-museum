"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { finishSubmission, startSubmission } from "@/lib/artworks/actions";
import { PROCESS_TYPE } from "@/lib/artworks/process";
import type { Medium } from "@/lib/artworks/mediums";
import { samePicture, sameSending, type Sending } from "@/lib/artworks/resend";
import type { Section } from "@/lib/artworks/sections";
import { submissionSchema } from "@/lib/artworks/submission";
import { browserSupabase } from "@/lib/supabase/browser";
import { ArtworkFields, DETAIL_FIELDS, isAcceptedImage, shrinkImage } from "../artwork-fields";
import { ProcessSteps } from "./process-steps";
import { VoiceRecorder, type Voice } from "./voice-recorder";

type Step = "idle" | "compressing" | "uploading" | "checking";

const STEP_LABEL: Record<Step, string> = {
  idle: "Gửi tranh",
  compressing: "Đang thu nhỏ ảnh…",
  uploading: "Đang tải ảnh lên…",
  checking: "Đang kiểm tra ảnh…",
};

export function SubmitForm({
  sections,
  mediums,
  fandoms,
  aiOn = false,
}: {
  sections: Section[];
  mediums: Medium[];
  fandoms: string[];
  aiOn?: boolean;
}) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sentCode, setSentCode] = useState<string | null>(null);
  // A new key empties the form, its preview and its counters for the next drawing.
  const [round, setRound] = useState(0);
  /** The picture the form will send, and the drawing-process photos aligned onto it (QV.3), null while being made. */
  const [picture, setPicture] = useState<File | null>(null);
  const [processFrames, setProcessFrames] = useState<Blob[] | null>([]);
  /** The student's own recording about it (3D.7). */
  const [voice, setVoice] = useState<Voice>(null);
  /**
   * The last attempt that did not end in "sent". `finish` asks for its result again; it is set only while that answer
   * is missing (the signal dropped), when the work may be in already.
   */
  const last = useRef<{ sending: Sending; id: string; finish: (() => ReturnType<typeof finishSubmission>) | null } | null>(
    null,
  );
  const busy = step !== "idle";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const data = new FormData(event.currentTarget);
    const picked = data.get("image");
    const fields: Record<string, string> = Object.fromEntries(
      [...DETAIL_FIELDS, "confirmOwnWork"].map((k) => [k, String(data.get(k) ?? "")]),
    );

    if (!(picked instanceof File) || picked.size === 0) return setError("Em chưa chọn ảnh.");
    if (!isAcceptedImage(picked)) return setError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
    // The text first, so a typo is reported before waiting for the picture. The server checks everything again.
    const early = submissionSchema.safeParse({ ...fields, imageType: picked.type, imageBytes: "1" });
    if (!early.success) return setError(early.error.issues[0].message);
    if (processFrames === null) return setError("Ảnh quá trình vẽ đang được nắn, em đợi một chút rồi gửi nhé.");
    const frames = processFrames;
    if (voice === "recording") return setError("Em đang thu âm: bấm Dừng thu, nghe lại rồi gửi nhé.");
    const recording = voice;
    const sending: Sending = { fields, picture: picked, frames, voice: recording?.blob ?? null };

    try {
      if (last.current?.finish && sameSending(last.current.sending, sending)) {
        setStep("checking");
        const finished = await last.current.finish();
        if ("code" in finished) return setSentCode(finished.code);
        last.current.finish = null;
      }
      setStep("compressing");
      const file = await shrinkImage(picked);

      setStep("uploading");
      const again = last.current && samePicture(last.current.sending.picture, picked) ? last.current.id : null;
      const started = await startSubmission(
        {
          ...fields,
          imageType: file.type,
          imageBytes: String(file.size),
          processSteps: String(frames.length),
          ...(recording && { voiceType: recording.type }),
        },
        again,
      );
      if ("error" in started) return setError(started.error);
      const attempt: NonNullable<typeof last.current> = { sending, id: started.artworkId, finish: null };
      last.current = attempt;
      const supabase = browserSupabase();
      if (!supabase) return setError("Chưa gửi được, em thử lại sau ít phút nhé.");
      const originals = supabase.storage.from("originals");
      const upload = await originals.uploadToSignedUrl(started.path, started.token, file, { contentType: file.type });
      if (upload.error) return setError("Ảnh chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
      for (const [i, link] of started.process.entries()) {
        const sent = await originals.uploadToSignedUrl(link.path, link.token, frames[i], { contentType: PROCESS_TYPE });
        if (sent.error) return setError("Ảnh quá trình vẽ chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
      }
      if (recording && started.voice) {
        const { voice: link } = started;
        const sent = await originals.uploadToSignedUrl(link.path, link.token, recording.blob, {
          contentType: recording.type,
        });
        if (sent.error) return setError("Bản ghi âm chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
      }

      setStep("checking");
      attempt.finish = () => finishSubmission(started.artworkId, file.type, frames.length, recording?.type ?? null);
      const finished = await attempt.finish();
      attempt.finish = null;
      if ("error" in finished) return setError(finished.error);
      setSentCode(finished.code);
    } catch {
      setError("Chưa gửi được. Em kiểm tra mạng rồi gửi lại nhé.");
    } finally {
      setStep("idle");
    }
  }

  function another() {
    setRound((r) => r + 1);
    setSentCode(null);
    setPicture(null);
    setProcessFrames([]);
    setVoice(null);
    last.current = null;
  }

  // Next keeps a page we leave and shows it as it was when we come back (Activity): after sending, coming back to
  // this page starts a new work rather than showing the last one as sent.
  useLayoutEffect(() => {
    if (!sentCode) return;
    return () => another();
  }, [sentCode]);

  if (sentCode) {
    return (
      <div role="status" className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <p className="font-semibold">Đã gửi tranh, đang chờ giáo viên duyệt.</p>
        <p className="mt-2 text-sm text-ink-soft">
          Mã tranh: <span className="font-mono">{sentCode}</span>. Khi được duyệt, tranh sẽ có trong triển lãm.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={another}
            className="rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
          >
            Đăng tranh khác
          </button>
          <Link
            href="/account/artworks"
            className="rounded-full border border-ink/15 px-6 py-3 font-semibold transition hover:bg-wall-deep"
          >
            Xem tranh của em
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form key={round} onSubmit={submit} className="mt-8 space-y-8" aria-busy={busy}>
      <ArtworkFields sections={sections} mediums={mediums} fandoms={fandoms} aiOn={aiOn} onPicture={setPicture} />

      <ProcessSteps key={round} picture={picture} onChange={setProcessFrames} />

      <VoiceRecorder key={`voice-${round}`} onChange={setVoice} />

      <label className="flex items-start gap-3">
        <input type="checkbox" name="confirmOwnWork" required className="mt-1 size-5 shrink-0 accent-accent" />
        <span>
          Em là người vẽ bức tranh này và đồng ý chia sẻ tranh trên Mini Museum theo{" "}
          <Link href="/rules" className="underline underline-offset-2" target="_blank">
            quy định
          </Link>
          .
        </span>
      </label>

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
        {STEP_LABEL[step]}
      </button>
    </form>
  );
}

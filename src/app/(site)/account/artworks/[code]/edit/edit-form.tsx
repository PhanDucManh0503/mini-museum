"use client";

import Link from "next/link";
import { useLayoutEffect, useState, type FormEvent } from "react";
import { T } from "@/components/i18n/t";
import { finishEdit, saveEdit, startEdit, type EditOutcome, type EditResult } from "@/lib/artworks/edit-actions";
import { PROCESS_TYPE } from "@/lib/artworks/process";
import { artworkDetailsSchema } from "@/lib/artworks/submission";
import { browserSupabase } from "@/lib/supabase/browser";
import type { Medium } from "@/lib/artworks/mediums";
import type { Section } from "@/lib/artworks/sections";
import { ArtworkFields, DETAIL_FIELDS, isAcceptedImage, shrinkImage, type ArtworkDefaults } from "../../artwork-fields";
import type { Voice } from "../../new/voice-recorder";
import { ProcessChoice, VoiceChoice, type VoiceMode } from "./extras";

type Step = "idle" | "compressing" | "uploading" | "saving";

/** What the button says for each kind of edit (editing.ts), and what the student reads once it is saved. */
const SAVE_LABEL: Record<Mode, string> = { save: "Lưu thay đổi", resubmit: "Lưu và gửi lại", propose: "Gửi bản sửa" };
const DONE: Record<EditOutcome, string> = {
  saved: "Đã lưu thay đổi.",
  resubmitted: "Đã gửi lại tranh, đang chờ giáo viên duyệt.",
  proposed: "Đã gửi bản sửa. Triển lãm vẫn hiện bản cũ tới khi giáo viên duyệt.",
};
type Mode = "save" | "resubmit" | "propose";

/** What the work has now, and links to redo its process photos and listen to its recording (repository.ts). */
export type WorkExtras = {
  processSteps: number;
  hasVoice: boolean;
  pictureUrl: string | null;
  voiceUrl: string | null;
};

export function EditForm({
  code,
  mode,
  sections,
  mediums,
  fandoms,
  defaults,
  currentImageUrl,
  extras,
  aiOn = false,
}: {
  code: string;
  /** save: a work waiting for review; resubmit: one a teacher asked to change; propose: one on show (P2.11). */
  mode: Mode;
  /** Open sections, and the work's own (DB.11). */
  sections: Section[];
  /** Open mediums, and the work's own (P3.14). */
  mediums: Medium[];
  fandoms: string[];
  defaults: ArtworkDefaults;
  currentImageUrl: string | null;
  extras: WorkExtras;
  aiOn?: boolean;
}) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Extract<EditResult, { code: string }> | null>(null);
  /** A new picture (straightened or not) and, for a work not on show yet, its process photos and recording. */
  const [picture, setPicture] = useState<File | null>(null);
  const [processRedo, setProcessRedo] = useState(false);
  const [processFrames, setProcessFrames] = useState<Blob[] | null>([]);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("keep");
  const [voice, setVoice] = useState<Voice>(null);
  const busy = step !== "idle";
  const onShow = mode === "propose";
  // A new picture redoes the process photos: the old ones were aligned onto the old picture.
  const redoing = !onShow && (processRedo || picture !== null);

  // Next keeps a page we leave and shows it as it was when we come back (Activity). After a save, coming back must
  // open the form again, not the "saved" message: reset when the page is hidden.
  useLayoutEffect(() => {
    if (!done) return;
    return () => {
      setDone(null);
      setError(null);
      setPicture(null);
      setProcessRedo(false);
      setProcessFrames([]);
      setVoiceMode("keep");
      setVoice(null);
    };
  }, [done]);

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
    if (redoing && processFrames === null) {
      return setError("Ảnh quá trình vẽ đang được nắn, em đợi một chút rồi lưu nhé.");
    }
    if (voice === "recording") return setError("Em đang thu âm: bấm Dừng thu, nghe lại rồi lưu nhé.");
    const frames = redoing ? (processFrames ?? []) : [];
    const recording = voice;
    // Left out: kept as they are (src/lib/artworks/editing.ts, ExtrasChange).
    const change: Record<string, string> = {
      ...(redoing && { processSteps: String(frames.length) }),
      ...(recording ? { voice: recording.type } : voiceMode === "remove" && { voice: "remove" }),
    };
    const sent = { ...fields, ...change };

    try {
      let result: EditResult;
      if (!hasImage && frames.length === 0 && !recording) {
        setStep("saving");
        result = await saveEdit(code, sent);
      } else {
        let file: File | null = null;
        if (hasImage) {
          setStep("compressing");
          file = await shrinkImage(picked);
        }
        setStep("uploading");
        const started = await startEdit(code, {
          ...sent,
          ...(file && { imageType: file.type, imageBytes: String(file.size) }),
        });
        if ("error" in started) return setError(started.error);
        const supabase = browserSupabase();
        if (!supabase) return setError("Chưa gửi được, em thử lại sau ít phút nhé.");
        const originals = supabase.storage.from("originals");
        if (file && started.picture) {
          const { path, token } = started.picture;
          const upload = await originals.uploadToSignedUrl(path, token, file, { contentType: file.type });
          if (upload.error) return setError("Ảnh chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
        }
        for (const [i, link] of started.process.entries()) {
          const upload = await originals.uploadToSignedUrl(link.path, link.token, frames[i], {
            contentType: PROCESS_TYPE,
          });
          if (upload.error) return setError("Ảnh quá trình vẽ chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
        }
        if (recording && started.voice) {
          const { path, token } = started.voice;
          const upload = await originals.uploadToSignedUrl(path, token, recording.blob, {
            contentType: recording.type,
          });
          if (upload.error) return setError("Bản ghi âm chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");
        }
        setStep("saving");
        result = await finishEdit(code, sent, { token: started.token, imageType: file?.type ?? null });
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
      <ArtworkFields
        sections={sections}
        mediums={mediums}
        fandoms={fandoms}
        defaults={defaults}
        currentImage={{ url: currentImageUrl }}
        aiOn={aiOn}
        onPicture={setPicture}
      />

      {onShow ? (
        (extras.processSteps > 0 || extras.hasVoice) && (
          <p className="rounded-lg bg-wall-deep px-4 py-3 text-sm">
            <T
              vi="Tranh đang trưng bày nên ảnh quá trình vẽ và bản thu âm chưa đổi được: bản sửa chỉ đổi chữ và ảnh tranh."
              en="It is on show, so its process photos and recording cannot change yet: an edit changes only the text and the picture."
            />
            {extras.processSteps > 0 && (
              <>
                {" "}
                <T
                  vi="Nếu em gửi ảnh tranh mới, ảnh quá trình vẽ cũ (căn theo ảnh cũ) sẽ bị bỏ khi giáo viên duyệt."
                  en="If you send a new picture, the old process photos (aligned onto the old one) go once your teacher accepts it."
                />
              </>
            )}
          </p>
        )
      ) : (
        <>
          <ProcessChoice
            steps={extras.processSteps}
            pictureUrl={extras.pictureUrl}
            newPicture={picture}
            redo={processRedo}
            onRedo={setProcessRedo}
            onFrames={setProcessFrames}
          />
          <VoiceChoice
            hasVoice={extras.hasVoice}
            voiceUrl={extras.voiceUrl}
            mode={voiceMode}
            onMode={setVoiceMode}
            onVoice={setVoice}
          />
        </>
      )}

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

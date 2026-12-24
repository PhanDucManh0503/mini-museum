"use client";

import { useEffect, useState } from "react";
import { Mic, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { T } from "@/components/i18n/t";
import { ProcessSteps } from "../../new/process-steps";
import { VoiceRecorder, type Voice } from "../../new/voice-recorder";

/**
 * The edit form's drawing-process photos (QV.3) and recording (3D.7), for a work not on show yet: kept as they are
 * until the student asks to redo or remove them. The parts are the posting form's; the server's side is in
 * src/lib/artworks/edit-actions.ts.
 */

const CHIP =
  "inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-50";
const BOX = "rounded-xl border border-ink/10 bg-white/60 p-4";

/**
 * Process photos. `redo` is the student's choice; a new picture always redoes them, since the old ones were aligned
 * onto the old picture. Redoing without a new picture aligns the new photos onto the current one, opened from
 * `pictureUrl`.
 */
export function ProcessChoice({
  steps,
  pictureUrl,
  newPicture,
  redo,
  onRedo,
  onFrames,
}: {
  steps: number;
  pictureUrl: string | null;
  newPicture: File | null;
  redo: boolean;
  onRedo: (redo: boolean) => void;
  onFrames: (frames: Blob[] | null) => void;
}) {
  const [current, setCurrent] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const opening = redo && !newPicture;

  useEffect(() => {
    if (!opening || current || !pictureUrl) return;
    let live = true;
    fetch(pictureUrl)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => live && setCurrent(new File([blob], "picture", { type: blob.type })))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [opening, current, pictureUrl]);

  if (!redo && !newPicture) {
    return (
      <section aria-labelledby="process-now" className={BOX}>
        <h2 id="process-now" className="font-semibold">
          <T vi="Ảnh quá trình vẽ" en="Drawing process photos" />
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          {steps > 0 ? (
            <T vi={`Tranh có ${steps} ảnh chụp lúc đang vẽ.`} en={`It has ${steps} photos taken while drawing.`} />
          ) : (
            <T vi="Tranh chưa có ảnh chụp lúc đang vẽ." en="It has no photos taken while drawing yet." />
          )}
        </p>
        {pictureUrl && (
          <button type="button" onClick={() => onRedo(true)} className={`${CHIP} mt-3`}>
            <RotateCcw aria-hidden className="size-4" />{" "}
            {steps > 0 ? (
              <T vi="Làm lại ảnh quá trình" en="Redo the process photos" />
            ) : (
              <T vi="Thêm ảnh quá trình" en="Add process photos" />
            )}
          </button>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {steps > 0 && (
        <p className="rounded-lg bg-wall-deep px-4 py-3 text-sm">
          {newPicture ? (
            <T
              vi={`Em đã chọn ảnh tranh mới, nên ${steps} ảnh quá trình cũ (căn theo ảnh cũ) sẽ bị bỏ khi em lưu. Em có thể thêm ảnh quá trình mới bên dưới.`}
              en={`You picked a new picture, so the ${steps} old process photos (aligned onto the old one) go when you save. You can add new ones below.`}
            />
          ) : (
            <T
              vi={`Ảnh em thêm dưới đây thay cho ${steps} ảnh cũ. Không thêm ảnh nào thì ảnh cũ bị bỏ khi em lưu.`}
              en={`The photos you add below replace the ${steps} old ones. Add none and the old ones go when you save.`}
            />
          )}
        </p>
      )}
      {failed ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          <T
            vi="Không mở được ảnh tranh hiện tại. Em tải lại trang rồi thử lại nhé."
            en="Could not open the current picture. Reload the page and try again."
          />
        </p>
      ) : (
        <ProcessSteps picture={newPicture ?? current} opening={opening} onChange={onFrames} />
      )}
      {!newPicture && (
        <button
          type="button"
          onClick={() => {
            onRedo(false);
            setFailed(false);
          }}
          className={CHIP}
        >
          <Undo2 aria-hidden className="size-4" /> <T vi="Giữ ảnh quá trình như cũ" en="Keep the process photos" />
        </button>
      )}
    </div>
  );
}

/** keep: the recording stays; redo: a new one replaces it once made; remove: it goes when the edit is saved. */
export type VoiceMode = "keep" | "redo" | "remove";

/** The recording: with none yet, the posting form's recorder; with one, listen to it, record again or remove it. */
export function VoiceChoice({
  hasVoice,
  voiceUrl,
  mode,
  onMode,
  onVoice,
}: {
  hasVoice: boolean;
  voiceUrl: string | null;
  mode: VoiceMode;
  onMode: (mode: VoiceMode) => void;
  onVoice: (voice: Voice) => void;
}) {
  if (!hasVoice) return <VoiceRecorder onChange={onVoice} />;
  if (mode === "redo") {
    return (
      <div className="space-y-3">
        <VoiceRecorder onChange={onVoice} />
        <button
          type="button"
          onClick={() => {
            onVoice(null);
            onMode("keep");
          }}
          className={CHIP}
        >
          <Undo2 aria-hidden className="size-4" /> <T vi="Giữ bản thu cũ" en="Keep the old recording" />
        </button>
      </div>
    );
  }
  return (
    <section aria-labelledby="voice-now" className={BOX}>
      <h2 id="voice-now" className="font-semibold">
        <T vi="Lời giới thiệu bằng giọng em" en="Introduce it in your own voice" />
      </h2>
      {mode === "remove" ? (
        <>
          <p className="mt-1 text-sm text-ink-soft">
            <T vi="Bản thu âm sẽ bị bỏ khi em lưu." en="The recording goes when you save." />
          </p>
          <button type="button" onClick={() => onMode("keep")} className={`${CHIP} mt-3`}>
            <Undo2 aria-hidden className="size-4" /> <T vi="Giữ bản thu" en="Keep the recording" />
          </button>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">
            <T vi="Tranh có bản thu âm của em." en="It has your recording." />
          </p>
          {voiceUrl && <audio controls preload="none" src={voiceUrl} className="mt-3 w-full" />}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => onMode("redo")} className={CHIP}>
              <Mic aria-hidden className="size-4 text-accent" /> <T vi="Thu bản mới" en="Record a new one" />
            </button>
            <button type="button" onClick={() => onMode("remove")} className={CHIP}>
              <Trash2 aria-hidden className="size-4" /> <T vi="Bỏ bản thu" en="Remove the recording" />
            </button>
          </div>
        </>
      )}
    </section>
  );
}

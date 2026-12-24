"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, RotateCcw, Square, Trash2 } from "lucide-react";
import { T } from "@/components/i18n/t";
import { MAX_VOICE_SECONDS, voiceTypeOf, type VoiceType } from "@/lib/artworks/voice";

/** What the form sends: the recording and its type, or "recording" while the student is still speaking. */
export type Voice = { blob: Blob; type: VoiceType } | "recording" | null;

/** Tried in order: Chrome and Edge record Opus in WebM, Safari AAC in MP4, Firefox Opus in Ogg. */
const CANDIDATES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
/** Speech needs little: about 350 KB for 90 seconds, quick to send over a phone's connection. */
const BITS_PER_SECOND = 32_000;

type Phase = "idle" | "starting" | "recording" | "done";
/** Why recording did not start. A recording made before stays, on screen and in what the form sends. */
type Problem = "unsupported" | "denied";

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const CHIP =
  "inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-50";

/**
 * The student's own recording about their work (docs/PLAN.md, 3D.7), made in the browser: record, listen back, record
 * again or drop it. Stops itself at MAX_VOICE_SECONDS. The form uploads it next to the picture; it is public only once
 * an admin has listened and approved the work. Leaving while recording drops the unfinished take, never the one before.
 */
export function VoiceRecorder({ onChange }: { onChange: (voice: Voice) => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** The finished recording the form holds. */
  const take = useRef<Exclude<Voice, "recording">>(null);
  /** True from "record" until a take is finished or fails; still true on coming back means it was cut short. */
  const active = useRef(false);
  const gone = useRef(false);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });

  function release() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }

  // Leaving the page while recording turns the microphone off, and the cut take is not sent. Next may keep the page and
  // show it again (Activity): the recorder then goes back to the last finished take.
  useEffect(() => {
    gone.current = false;
    // Its link was revoked on leaving (below).
    if (take.current) setUrl(URL.createObjectURL(take.current.blob));
    if (active.current) {
      active.current = false;
      setPhase(take.current ? "done" : "idle");
      report.current(take.current);
    }
    return () => {
      gone.current = true;
      if (recorder.current) recorder.current.onstop = null;
      release();
    };
  }, []);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  async function start() {
    setProblem(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return setProblem("unsupported");
    const mimeType = CANDIDATES.find((t) => MediaRecorder.isTypeSupported(t));
    const fail = (why: Problem) => {
      active.current = false;
      release();
      setPhase(take.current ? "done" : "idle");
      setProblem(why);
    };
    active.current = true;
    setPhase("starting");
    let opened: MediaStream;
    try {
      opened = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      return gone.current ? undefined : fail("denied");
    }
    // Left while the browser was asking: the microphone must not stay on.
    if (gone.current || !active.current) return opened.getTracks().forEach((track) => track.stop());
    stream.current = opened;
    const rec = new MediaRecorder(opened, { ...(mimeType && { mimeType }), audioBitsPerSecond: BITS_PER_SECOND });
    const type = voiceTypeOf(rec.mimeType || mimeType || "");
    if (!type) return fail("unsupported");
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      release();
      active.current = false;
      const blob = new Blob(chunks, { type });
      take.current = { blob, type };
      setUrl(URL.createObjectURL(blob));
      setPhase("done");
      report.current(take.current);
    };
    recorder.current = rec;
    const began = Date.now();
    setSeconds(0);
    rec.start(1000);
    setPhase("recording");
    onChange("recording");
    timer.current = setInterval(() => {
      const s = (Date.now() - began) / 1000;
      setSeconds(s);
      if (s >= MAX_VOICE_SECONDS && rec.state === "recording") rec.stop();
    }, 250);
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  function drop() {
    setUrl(null);
    setPhase("idle");
    setProblem(null);
    take.current = null;
    onChange(null);
  }

  return (
    <section aria-labelledby="voice-heading" className="rounded-xl border border-ink/10 bg-white/60 p-4">
      <h2 id="voice-heading" className="font-semibold">
        <T vi="Lời giới thiệu bằng giọng em" en="Introduce it in your own voice" />{" "}
        <span className="font-normal text-ink-soft">
          <T vi="(không bắt buộc)" en="(optional)" />
        </span>
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        <T
          vi={`Nói vài câu về tranh: em vẽ ai, vẽ bằng gì, chỗ nào em thích nhất (tối đa ${MAX_VOICE_SECONDS} giây). Khi tranh được duyệt, người xem nghe được giọng em ở trang tranh và trong phòng 3D, nên đừng nói họ tên đầy đủ, lớp hay trường của em.`}
          en={`Say a few words about it: who you drew, with what, the part you like best (up to ${MAX_VOICE_SECONDS} seconds). Once it is approved, visitors hear your voice on its page and in the 3D room, so do not say your full name, class or school.`}
        />
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(phase === "idle" || phase === "starting") && (
          <button type="button" onClick={() => void start()} disabled={phase === "starting"} className={CHIP}>
            <Mic aria-hidden className="size-4 text-accent" /> <T vi="Bắt đầu thu" en="Start recording" />
          </button>
        )}
        {phase === "recording" && (
          <>
            <button type="button" onClick={stop} className={CHIP}>
              <Square aria-hidden className="size-4 fill-danger text-danger" /> <T vi="Dừng thu" en="Stop recording" />
            </button>
            <span role="status" className="text-sm tabular-nums text-ink-soft">
              <span aria-hidden className="mr-1.5 inline-block size-2 animate-pulse rounded-full bg-danger" />
              <T
                vi={`Đang thu ${time(seconds)} / ${time(MAX_VOICE_SECONDS)}`}
                en={`Recording ${time(seconds)} / ${time(MAX_VOICE_SECONDS)}`}
              />
            </span>
          </>
        )}
        {phase === "done" && url && (
          <>
            <audio controls src={url} className="w-full">
              <T vi="Trình duyệt không phát được âm thanh." en="Your browser cannot play this audio." />
            </audio>
            <button type="button" onClick={() => void start()} className={CHIP}>
              <RotateCcw aria-hidden className="size-4" /> <T vi="Thu lại" en="Record again" />
            </button>
            <button type="button" onClick={drop} className={CHIP}>
              <Trash2 aria-hidden className="size-4" /> <T vi="Bỏ bản thu" en="Remove the recording" />
            </button>
          </>
        )}
      </div>

      {problem && phase === "done" && (
        <p className="mt-2 text-sm text-ink-soft">
          <T
            vi="Bản thu trước vẫn còn và sẽ được gửi. Không muốn gửi thì bấm Bỏ bản thu."
            en="Your last recording is still here and will be sent. If you do not want that, remove it."
          />
        </p>
      )}
      {problem === "denied" && (
        <p role="alert" className="mt-2 text-sm text-danger">
          <T
            vi="Chưa mở được micro. Em cho phép trang này dùng micro (biểu tượng ổ khoá cạnh địa chỉ trang) rồi bấm lại nhé."
            en="The microphone did not open. Allow this page to use it (the lock icon by the address) and try again."
          />
        </p>
      )}
      {problem === "unsupported" && (
        <p role="alert" className="mt-2 text-sm text-danger">
          <T
            vi="Trình duyệt này chưa thu âm được. Em thử Chrome hoặc Safari bản mới nhé; không thu cũng gửi tranh được."
            en="This browser cannot record. Try a recent Chrome or Safari; you can post without a recording."
          />
        </p>
      )}
    </section>
  );
}

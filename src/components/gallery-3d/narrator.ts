"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readingTimeMs, utteranceIn, voiceFor } from "@/components/speech";
import type { Lang } from "@/lib/i18n/lang";

/**
 * Plays a narration as a list of segments, one subtitle per segment.
 * - A segment with `audioUrl` plays that file (a student's recording or pre-generated voice).
 * - Otherwise the text is spoken by the browser's voice for the narration's language (Vietnamese or English), one
 *   sentence at a time so the subtitle always matches what is being said.
 * - With no voice for that language (or with the sound turned off, recordings included) the subtitles advance on a reading timer, so the
 *   narration still flows and no foreign voice mangles the text.
 */
export type Segment = {
  text: string;
  audioUrl?: string;
  /** Runs when this segment starts (once: not again when resuming after a pause). */
  onStart?: () => void;
  /** Keep this segment at least this long, e.g. while something plays on screen. */
  minMs?: number;
};

/** "recordings": no voice for the language, but a recording still plays; "subtitles": the visitor turned sound off. */
export type VoiceMode = "voice" | "recordings" | "subtitles";

type Run = {
  segments: Segment[];
  index: number;
  onDone: () => void;
  lang: Lang;
  paused: boolean;
  token: number;
  /** Index of the segment whose onStart has run, and when it started. */
  started: number;
  startedAt: number;
  timer?: ReturnType<typeof setTimeout>;
  audio?: HTMLAudioElement;
};

/** True when the browser can speak the language, or when we cannot tell yet (voices not loaded). */
function canSpeak(lang: Lang): boolean {
  if (!("speechSynthesis" in window)) return false;
  return window.speechSynthesis.getVoices().length === 0 || Boolean(voiceFor(lang));
}

export function useNarrator(mode: VoiceMode) {
  const [caption, setCaption] = useState<string | null>(null);
  /** What is being said now is a recording, not the browser's voice. */
  const [recorded, setRecorded] = useState(false);
  const run = useRef<Run | null>(null);
  const modeRef = useRef(mode);

  const halt = useCallback((r: Run) => {
    clearTimeout(r.timer);
    r.audio?.pause();
    r.audio = undefined;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const play = useCallback(
    function playSegment(r: Run) {
      if (run.current !== r || r.paused) return;
      if (r.index >= r.segments.length) {
        run.current = null;
        setCaption(null);
        r.onDone();
        return;
      }
      const token = ++r.token;
      r.audio = undefined;
      const segment = r.segments[r.index];
      setCaption(segment.text);
      setRecorded(Boolean(segment.audioUrl));
      if (r.started !== r.index) {
        r.started = r.index;
        r.startedAt = performance.now();
        segment.onStart?.();
      }

      const next = () => {
        if (run.current !== r || r.paused || r.token !== token) return;
        clearTimeout(r.timer);
        const wait = (segment.minMs ?? 0) - (performance.now() - r.startedAt);
        if (wait > 50) {
          r.timer = setTimeout(next, wait);
          return;
        }
        r.index += 1;
        playSegment(r);
      };
      const onTimer = (ms: number) => {
        r.timer = setTimeout(next, ms);
      };

      if (segment.audioUrl && modeRef.current !== "subtitles") {
        const audio = new Audio(segment.audioUrl);
        r.audio = audio;
        audio.onended = next;
        // Not loaded, or the browser refuses to play: keep its subtitle up long enough to read.
        let failed = false;
        const onFail = () => {
          if (failed || run.current !== r || r.paused || r.token !== token) return;
          failed = true;
          onTimer(readingTimeMs(segment.text));
        };
        audio.onerror = onFail;
        audio.play().catch(onFail);
        return;
      }
      if (modeRef.current === "voice" && canSpeak(r.lang)) {
        const utterance = utteranceIn(r.lang, segment.text);
        const spokenAt = performance.now();
        utterance.onend = next;
        utterance.onerror = (e) => {
          // Cancelling (pause/stop/skip) also fires an error: nothing to do.
          if (e.error === "interrupted" || e.error === "canceled") return;
          if (run.current !== r || r.paused || r.token !== token) return;
          // The voice failed (often at once, e.g. no voice installed): keep the subtitle up for its reading time,
          // as without a voice, instead of flashing through every sentence.
          clearTimeout(r.timer);
          onTimer(Math.max(0, readingTimeMs(segment.text) - (performance.now() - spokenAt)));
        };
        window.speechSynthesis.speak(utterance);
        // Some browsers never fire `end`; never let the tour get stuck.
        onTimer(readingTimeMs(segment.text) * 2.5 + 3000);
        return;
      }
      onTimer(readingTimeMs(segment.text));
    },
    [],
  );

  const stop = useCallback(() => {
    const r = run.current;
    run.current = null;
    if (r) halt(r);
    setCaption(null);
  }, [halt]);

  const speak = useCallback(
    (segments: Segment[], onDone: () => void, lang: Lang = "vi") => {
      stop();
      const r: Run = { segments, index: 0, onDone, lang, paused: false, token: 0, started: -1, startedAt: 0 };
      run.current = r;
      play(r);
    },
    [play, stop],
  );

  const pause = useCallback(() => {
    const r = run.current;
    if (!r || r.paused) return;
    r.paused = true;
    halt(r);
  }, [halt]);

  /** Continues from the start of the sentence that was interrupted. */
  const resume = useCallback(() => {
    const r = run.current;
    if (!r || !r.paused) return;
    r.paused = false;
    play(r);
  }, [play]);

  // Switching voice on/off mid-sentence restarts that sentence in the new mode.
  useEffect(() => {
    if (modeRef.current === mode) return;
    const wasOn = modeRef.current !== "subtitles";
    modeRef.current = mode;
    const r = run.current;
    // A recording plays on when only the browser's voices turned out to be there or not.
    if (r?.audio && wasOn && mode !== "subtitles") return;
    if (r && !r.paused) {
      halt(r);
      play(r);
    }
  }, [mode, halt, play]);

  useEffect(() => stop, [stop]);

  return { caption, recorded, speak, stop, pause, resume };
}

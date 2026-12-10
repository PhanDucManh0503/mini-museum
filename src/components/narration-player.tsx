"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Pause, Volume2 } from "lucide-react";

/**
 * Plays a work's commentary. A recorded/pre-generated audio file is used when there is one;
 * otherwise the commentary text is read aloud by the browser's own Vietnamese voice (free, no server cost).
 */
export function NarrationPlayer({ audioUrl, text }: { audioUrl?: string; text?: string }) {
  if (audioUrl) {
    return (
      <audio controls preload="none" src={audioUrl} className="w-full">
        Trình duyệt không phát được âm thanh.
      </audio>
    );
  }
  if (!text) return null;
  return <SpeechButton text={text} />;
}

const noopSubscribe = () => () => {};

function subscribeVoices(onChange: () => void) {
  window.speechSynthesis.addEventListener("voiceschanged", onChange);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", onChange);
}

/** True until the voice list has loaded, so the warning only shows once we know there is no Vietnamese voice. */
function vietnameseVoiceSnapshot() {
  const voices = window.speechSynthesis.getVoices();
  return voices.length === 0 || voices.some((v) => v.lang.toLowerCase().startsWith("vi"));
}

function SpeechButton({ text }: { text: string }) {
  // Server render: not supported, so the button only appears after hydration on browsers that can speak.
  const supported = useSyncExternalStore(noopSubscribe, () => "speechSynthesis" in window, () => false);
  return supported ? <SpeechControls text={text} /> : null;
}

function SpeechControls({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  const hasVietnameseVoice = useSyncExternalStore(subscribeVoices, vietnameseVoiceSnapshot, () => true);

  // Stop speaking when the visitor leaves the page or moves to the next tour stop.
  useEffect(() => () => window.speechSynthesis.cancel(), []);

  const toggle = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "vi-VN";
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("vi"));
    if (voice) utterance.voice = voice;
    utterance.rate = 0.95;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    synth.cancel();
    synth.speak(utterance);
    setSpeaking(true);
  };

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={speaking}
        className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-accent/90"
      >
        {speaking ? <Pause aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}
        {speaking ? "Dừng thuyết minh" : "Nghe thuyết minh"}
      </button>
      {!hasVietnameseVoice && (
        <p className="mt-2 text-xs text-ink-soft">
          Thiết bị này chưa có giọng đọc tiếng Việt nên giọng đọc có thể không chuẩn. Bạn vẫn đọc được nội dung bên dưới.
        </p>
      )}
    </div>
  );
}

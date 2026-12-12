"use client";

import { useEffect, useState } from "react";
import { Pause, Volume2 } from "lucide-react";
import { T } from "@/components/i18n/t";
import { useLang } from "@/components/i18n/use-lang";
import { useSpeechSupported, useVoice, utteranceIn } from "@/components/speech";

/**
 * Plays a work's commentary. A recorded/pre-generated audio file is used when there is one; otherwise the commentary
 * text is read aloud by the browser's own voice (free, no server cost): in English when the interface is in English
 * and the work has an English commentary (`textEn`), in Vietnamese otherwise.
 */
export function NarrationPlayer({ audioUrl, text, textEn }: { audioUrl?: string; text?: string; textEn?: string }) {
  if (audioUrl) {
    return (
      <audio controls preload="none" src={audioUrl} className="w-full">
        <T vi="Trình duyệt không phát được âm thanh." en="Your browser cannot play this audio." />
      </audio>
    );
  }
  if (!text) return null;
  return <SpeechButton text={text} textEn={textEn} />;
}

function SpeechButton({ text, textEn }: { text: string; textEn?: string }) {
  // Server render: not supported, so the button only appears after hydration on browsers that can speak.
  const supported = useSpeechSupported();
  const english = useLang() === "en" && Boolean(textEn);
  // Switching the language mid-sentence starts over in the new one (the old controls stop speaking as they go).
  return supported ? <SpeechControls key={english ? "en" : "vi"} english={english} text={english ? textEn! : text} /> : null;
}

function SpeechControls({ text, english }: { text: string; english: boolean }) {
  const [speaking, setSpeaking] = useState(false);
  const lang = english ? "en" : "vi";
  const voice = useVoice(lang);

  // Stop speaking when the visitor leaves the page or moves to the next tour stop.
  useEffect(() => () => window.speechSynthesis.cancel(), []);

  const toggle = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = utteranceIn(lang, text);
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
        {speaking ? (
          <T vi="Dừng thuyết minh" en="Stop narration" />
        ) : (
          <T vi="Nghe thuyết minh" en={english ? "Play narration" : "Play narration (in Vietnamese)"} />
        )}
      </button>
      {voice === "no" && (
        <p className="mt-2 text-xs text-ink-soft">
          {english ? (
            <T
              vi="Thiết bị này chưa có giọng đọc tiếng Anh nên giọng đọc có thể không chuẩn."
              en="This device has no English voice, so the reading may sound off. The text is below."
            />
          ) : (
            <T
              vi="Thiết bị này chưa có giọng đọc tiếng Việt nên giọng đọc có thể không chuẩn. Bạn vẫn đọc được nội dung bên dưới."
              en="This device has no Vietnamese voice, so the reading may sound off. The text is below."
            />
          )}
        </p>
      )}
    </div>
  );
}

"use client";

import { useSyncExternalStore } from "react";
import type { Lang } from "@/lib/i18n/lang";

/**
 * Browser text-to-speech helpers shared by the narration button and the 3D room. Narration is spoken in the
 * interface language: Vietnamese, or English when the visitor switched the site to English.
 */

const noopSubscribe = () => () => {};

function subscribeVoices(onChange: () => void) {
  if (!("speechSynthesis" in window)) return () => {};
  window.speechSynthesis.addEventListener("voiceschanged", onChange);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", onChange);
}

/** "unknown" until the browser has loaded its voice list. */
function voiceSnapshot(lang: Lang): "yes" | "no" | "unknown" {
  if (!("speechSynthesis" in window)) return "no";
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return "unknown";
  return voices.some((v) => v.lang.toLowerCase().startsWith(lang)) ? "yes" : "no";
}

/** Whether the browser can speak at all. False on the server and during hydration. */
export function useSpeechSupported(): boolean {
  return useSyncExternalStore(noopSubscribe, () => "speechSynthesis" in window, () => false);
}

/** Whether a voice for the language is installed. "unknown" on the server and until voices load. */
export function useVoice(lang: Lang): "yes" | "no" | "unknown" {
  return useSyncExternalStore(subscribeVoices, () => voiceSnapshot(lang), () => "unknown");
}

/** An installed voice for the language: the browser's default one for it when it marks one. */
export function voiceFor(lang: Lang): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  return voices.find((v) => v.default) ?? voices.find((v) => v.lang.toLowerCase() === "en-us") ?? voices[0];
}

/** An utterance in the language, using its installed voice when there is one. */
export function utteranceIn(lang: Lang, text: string): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === "en" ? "en-US" : "vi-VN";
  const voice = voiceFor(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = 0.95;
  return utterance;
}



/** Splits text into sentences, so each can be spoken with its own subtitle. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** About how long a sentence takes to read on screen, for subtitle-only mode. */
export function readingTimeMs(text: string): number {
  return Math.max(2200, text.length * 65);
}

"use client";

import { useSyncExternalStore } from "react";

/** Browser text-to-speech helpers shared by the narration button and the 3D audio tour. */

const noopSubscribe = () => () => {};

function subscribeVoices(onChange: () => void) {
  if (!("speechSynthesis" in window)) return () => {};
  window.speechSynthesis.addEventListener("voiceschanged", onChange);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", onChange);
}

/** "unknown" until the browser has loaded its voice list. */
function vietnameseVoiceSnapshot(): "yes" | "no" | "unknown" {
  if (!("speechSynthesis" in window)) return "no";
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return "unknown";
  return voices.some((v) => v.lang.toLowerCase().startsWith("vi")) ? "yes" : "no";
}

/** Whether the browser can speak at all. False on the server and during hydration. */
export function useSpeechSupported(): boolean {
  return useSyncExternalStore(noopSubscribe, () => "speechSynthesis" in window, () => false);
}

/** Whether a Vietnamese voice is installed. "unknown" on the server and until voices load. */
export function useVietnameseVoice(): "yes" | "no" | "unknown" {
  return useSyncExternalStore(subscribeVoices, vietnameseVoiceSnapshot, () => "unknown");
}

export function vietnameseVoice(): SpeechSynthesisVoice | undefined {
  return window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith("vi"));
}

/** A Vietnamese utterance using the installed Vietnamese voice when there is one. */
export function vietnameseUtterance(text: string): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "vi-VN";
  const voice = vietnameseVoice();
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

"use client";

import { useEffect } from "react";
import { useProgress } from "@react-three/drei";
import { Headphones, Pause, Play, Square } from "lucide-react";
import { T } from "@/components/i18n/t";

/** The gallery's on-screen buttons and the loading cover shown until the first room is ready. */

/** Starts or stops a painting's narration. */
export function ListenButton({
  playing,
  onClick,
  paused,
  onPause,
}: {
  playing: boolean;
  onClick: () => void;
  paused: boolean;
  /** Pauses or resumes it; shown while it plays. */
  onPause: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[13px] font-semibold text-white hover:bg-accent/90 sm:text-sm"
      >
        {playing ? <Square aria-hidden className="size-4" /> : <Headphones aria-hidden className="size-4" />}
        {playing ? <T vi="Dừng nghe" en="Stop" /> : <T vi="Nghe thuyết minh" en="Listen" />}
      </button>
      {playing && (
        <button
          type="button"
          onClick={onPause}
          aria-pressed={paused}
          className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 px-3 py-1 text-[13px] font-semibold text-accent hover:bg-accent-soft sm:text-sm"
        >
          {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
          {paused ? <T vi="Tiếp tục" en="Resume" /> : <T vi="Tạm dừng" en="Pause" />}
        </button>
      )}
    </>
  );
}

/** A round control; the text label shows on wider screens, and is always the accessible name. */
export function ControlButton({
  label,
  onClick,
  iconOnly = false,
  pressed,
  title,
  children,
}: {
  label: string;
  onClick: () => void;
  iconOnly?: boolean;
  /** For an on/off button: whether it is on. */
  pressed?: boolean;
  /** The tooltip, when it should say more than the label (a keyboard shortcut). */
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={title ?? label}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm font-semibold hover:bg-wall-deep sm:px-3 sm:py-2 ${
        pressed ? "bg-accent-soft text-accent" : ""
      }`}
    >
      {children}
      {!iconOnly && <span className="hidden lg:inline">{label}</span>}
    </button>
  );
}

/**
 * Covers the room until the first view has loaded. Only once: later loads (another room's paintings, the background
 * fetch of the next room) happen behind the room, and each painting appears as soon as its image arrives.
 */
export function LoadingOverlay({ onDone }: { onDone: () => void }) {
  const { active, progress, total } = useProgress();
  const done = total > 0 && !active;
  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);
  if (done) return null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-wall">
      <p className="font-display text-lg font-semibold">
        <T vi="Đang mở cửa phòng tranh…" en="Opening the gallery…" />
      </p>
      <div className="h-2 w-56 overflow-hidden rounded-full bg-wall-deep">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(progress)}%` }} />
      </div>
      <p className="text-sm tabular-nums text-ink-soft">{Math.round(progress)}%</p>
    </div>
  );
}

"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Canvas } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { ArrowLeft, ArrowRight, Headphones, Info, Layers, Pause, Play, Square, Volume2, VolumeX, X } from "lucide-react";
import { NarrationPlayer } from "@/components/narration-player";
import { splitSentences, useVietnameseVoice } from "@/components/speech";
import { useNarrator, type Segment } from "@/components/gallery-3d/narrator";
import {
  GalleryScene,
  useHoverCursorReset,
  type ProcessPlay,
  type WalkRequest,
} from "@/components/gallery-3d/scene";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { ANONYMOUS_ARTIST, mediumLabel, themeLabel } from "@/lib/artworks/schema";
import { layoutHall, type PlacedArtwork } from "@/lib/gallery-3d/layout";
import { totalMs } from "@/lib/process/timeline";
import { artworkPath } from "@/lib/site";

export type Gallery3DEntry = { artwork: PublicArtwork; note?: string };

/**
 * Audio tour state.
 * walking: gliding to the painting · ready: arrived while paused · speaking: narrating · between: short pause
 * before moving on.
 */
type Tour = { index: number; phase: "walking" | "ready" | "speaking" | "between"; paused: boolean };

/** Pause after a painting's narration before walking to the next one. */
const BETWEEN_PAINTINGS_MS = 1500;

/**
 * What the guide says at a painting: the tour note, an introduction, the drawing process if there is one
 * (played on the wall, `playProcess`), then the commentary or the student's words.
 */
function tourScript({ artwork, note }: PlacedArtwork, playProcess: () => void): Segment[] {
  const sentences: string[] = [];
  if (note) sentences.push(...splitSentences(note));
  sentences.push(
    artwork.artistName === ANONYMOUS_ARTIST
      ? `Đây là bức tranh ${artwork.title}.`
      : `Đây là bức tranh ${artwork.title}, của bạn ${artwork.artistName}.`,
  );
  // Notes often name the medium already ("vẽ bằng màu nước"); only say it when they don't.
  if (artwork.medium && !note?.toLowerCase().includes(mediumLabel(artwork.medium).toLowerCase())) {
    sentences.push(`Tranh vẽ bằng ${mediumLabel(artwork.medium).toLowerCase()}.`);
  }
  const segments: Segment[] = sentences.map((text) => ({ text }));

  if (artwork.processFrames) {
    segments.push({
      text: "Cùng xem bức tranh được vẽ qua từng bước, từ nét chì tới lúc hoàn thành.",
      onStart: playProcess,
      // Stay on this line until the reveal on the wall has finished.
      minMs: totalMs(artwork.processFrames.length) + 300,
    });
  }

  const anonymous = artwork.artistName === ANONYMOUS_ARTIST;
  if (artwork.audioUrl) {
    const fallback = anonymous ? "Lời giới thiệu của người vẽ." : `Lời giới thiệu của bạn ${artwork.artistName}.`;
    segments.push({ text: artwork.narration ?? fallback, audioUrl: artwork.audioUrl });
  } else if (artwork.narration) {
    segments.push(...splitSentences(artwork.narration).map((text) => ({ text })));
  } else if (artwork.description) {
    const [first, ...rest] = splitSentences(artwork.description);
    const lead = anonymous ? "Người vẽ chia sẻ" : `Bạn ${artwork.artistName} chia sẻ`;
    segments.push({ text: `${lead}: ${first}` }, ...rest.map((text) => ({ text })));
  }
  return segments;
}

export default function Gallery3D({ entries }: { entries: Gallery3DEntry[] }) {
  const layout = useMemo(() => layoutHall(entries), [entries]);
  const total = layout.items.length;

  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [walkTo, setWalkTo] = useState<WalkRequest | null>(null);
  const [showHelp, setShowHelp] = useState(true);
  const [finished, setFinished] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [processPlay, setProcessPlay] = useState<ProcessPlay | null>(null);
  const requestId = useRef(0);
  const processId = useRef(0);
  useHoverCursorReset();

  const vietnamese = useVietnameseVoice();
  const noVietnameseVoice = vietnamese === "no";
  const {
    caption,
    speak,
    stop: stopNarration,
    pause: pauseNarration,
    resume: resumeNarration,
  } = useNarrator(voiceOn && !noVietnameseVoice ? "voice" : "subtitles");

  // Tour state is read by callbacks that fire later (arrival, end of narration), so a ref mirrors it.
  const [tour, setTourState] = useState<Tour | null>(null);
  const tourRef = useRef<Tour | null>(null);
  const pendingArrival = useRef<number | null>(null);
  const betweenTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const setTour = useCallback((next: Tour | null) => {
    tourRef.current = next;
    setTourState(next);
  }, []);

  /** Plays a painting's drawing process on the wall (restarts it if already playing). */
  const playProcess = useCallback((index: number) => {
    setProcessPlay({ index, id: ++processId.current });
  }, []);
  const onProcessDone = useCallback((id: number) => {
    setProcessPlay((p) => (p?.id === id ? null : p));
  }, []);

  /** Glides to the viewing spot of a painting; returns the request id. */
  const walkToPainting = useCallback(
    (index: number) => {
      const item = layout.items[index];
      // Portrait phones see less width and the panel covers the bottom: stand further back and look slightly
      // down, so the whole painting shows.
      const narrow = window.matchMedia("(max-width: 639px)").matches;
      const back = narrow ? (item.side === "left" ? 1.3 : -1.3) : 0;
      const id = ++requestId.current;
      setWalkTo({ ...item.view, z: item.view.z + back, pitch: narrow ? -0.16 : 0, id });
      return id;
    },
    [layout],
  );

  const stopTour = useCallback(() => {
    clearTimeout(betweenTimer.current);
    pendingArrival.current = null;
    stopNarration();
    setTour(null);
  }, [stopNarration, setTour]);

  const startTourAt = useCallback(
    (index: number) => {
      if (!layout.items[index]) return;
      clearTimeout(betweenTimer.current);
      stopNarration();
      setShowHelp(false);
      setFinished(false);
      setSelected(index);
      pendingArrival.current = walkToPainting(index);
      setTour({ index, phase: "walking", paused: false });
    },
    [layout, stopNarration, setTour, walkToPainting],
  );

  const narrate = useCallback(
    (index: number) => {
      setTour({ index, phase: "speaking", paused: false });
      speak(tourScript(layout.items[index], () => playProcess(index)), () => {
        const t = tourRef.current;
        if (!t || t.index !== index) return;
        setTour({ ...t, phase: "between" });
        betweenTimer.current = setTimeout(() => {
          const now = tourRef.current;
          if (!now || now.paused || now.index !== index) return;
          if (index + 1 < total) {
            startTourAt(index + 1);
          } else {
            stopTour();
            setFinished(true);
          }
        }, BETWEEN_PAINTINGS_MS);
      });
    },
    [layout, speak, setTour, startTourAt, stopTour, total, playProcess],
  );

  const onArrive = useCallback(
    (id: number) => {
      const t = tourRef.current;
      if (!t || t.phase !== "walking" || id !== pendingArrival.current) return;
      pendingArrival.current = null;
      if (t.paused) setTour({ ...t, phase: "ready" });
      else narrate(t.index);
    },
    [narrate, setTour],
  );

  const pauseTour = useCallback(() => {
    const t = tourRef.current;
    if (!t || t.paused) return;
    clearTimeout(betweenTimer.current);
    pauseNarration();
    setTour({ ...t, paused: true });
  }, [pauseNarration, setTour]);

  const resumeTour = useCallback(() => {
    const t = tourRef.current;
    if (!t || !t.paused) return;
    if (t.phase === "speaking") {
      setTour({ ...t, paused: false });
      resumeNarration();
    } else if (t.phase === "ready") {
      narrate(t.index);
    } else if (t.phase === "between") {
      if (t.index + 1 < total) startTourAt(t.index + 1);
      else {
        stopTour();
        setFinished(true);
      }
    } else {
      setTour({ ...t, paused: false });
    }
  }, [narrate, resumeNarration, setTour, startTourAt, stopTour, total]);

  useEffect(() => () => clearTimeout(betweenTimer.current), []);

  /** Clicking a painting: during the tour, continue the tour from there; otherwise walk up and show its panel. */
  const selectPainting = useCallback(
    (index: number) => {
      if (tourRef.current) {
        startTourAt(index);
        return;
      }
      setSelected(index);
      setShowHelp(false);
      setFinished(false);
      walkToPainting(index);
    },
    [startTourAt, walkToPainting],
  );

  const walkFloor = useCallback(
    (x: number, z: number) => {
      if (tourRef.current) stopTour();
      setSelected(null);
      setWalkTo({ x, z, id: ++requestId.current });
    },
    [stopTour],
  );

  const onManualMove = useCallback(() => {
    if (tourRef.current) stopTour();
  }, [stopTour]);

  const step = (delta: number) => {
    const from = tour?.index ?? selected;
    const next = from === null ? (delta > 0 ? 0 : total - 1) : (from + delta + total) % total;
    if (tour) startTourAt(next);
    else selectPainting(next);
  };

  const activeIndex = tour?.index ?? selected;
  const current = !tour && selected !== null ? layout.items[selected] : null;
  const touring = tour ? layout.items[tour.index] : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#2e2620]">
      <Canvas
        camera={{ fov: 70, near: 0.05, far: 100, position: [layout.start.x, 1.6, layout.start.z] }}
        dpr={[1, 1.75]}
        gl={{ antialias: true }}
        aria-label="Phòng tranh 3D"
        className="touch-none"
      >
        <Suspense fallback={null}>
          <GalleryScene
            layout={layout}
            hovered={hovered}
            active={activeIndex}
            walkTo={walkTo}
            onHover={setHovered}
            onSelect={selectPainting}
            onWalk={walkFloor}
            onArrive={onArrive}
            onManualMove={onManualMove}
            processPlay={processPlay}
            onProcessDone={onProcessDone}
          />
        </Suspense>
      </Canvas>

      <LoadingOverlay />

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-2.5 sm:p-4">
        <Link
          href="/gallery"
          className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/85 px-2.5 py-1.5 text-xs font-medium shadow-sm backdrop-blur hover:bg-white sm:px-3 sm:text-sm"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <span className="sm:hidden [@media(max-height:500px)]:sr-only">Danh sách</span>
          <span className="hidden sm:inline [@media(max-height:500px)]:sr-only">Xem dạng danh sách</span>
        </Link>
        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/85 px-2.5 py-1.5 text-xs font-medium shadow-sm backdrop-blur hover:bg-white sm:px-3 sm:text-sm"
          aria-expanded={showHelp}
        >
          <Info aria-hidden className="size-4" />
          <span className="[@media(max-height:500px)]:sr-only">Cách tham quan</span>
        </button>
      </div>

      {showHelp && (
        <div className="absolute left-1/2 top-12 max-h-[calc(100%-8rem)] w-[min(92vw,26rem)] -translate-x-1/2 overflow-y-auto rounded-2xl bg-white/92 p-3.5 text-[13px] shadow-lg sm:top-16 sm:max-h-[calc(100%-9rem)] sm:p-4 sm:text-sm backdrop-blur [@media(max-height:500px)]:top-3 [@media(max-height:500px)]:max-h-[calc(100%-5rem)] [@media(max-height:500px)]:w-[min(60vw,26rem)]">
          <p className="font-display text-[15px] font-semibold sm:text-base">Chào mừng đến phòng tranh</p>
          <ul className="mt-2 space-y-1 text-ink-soft">
            <li>• Bấm “Tour có thuyết minh” để được dẫn đi xem từng bức tranh và nghe giới thiệu.</li>
            <li>• Hoặc tự do: kéo chuột/vuốt để nhìn, bấm xuống sàn để đi tới, bấm vào tranh để xem.</li>
            {/* Keyboard help only where there is a mouse, not on phones and tablets. */}
            <li className="pointer-coarse:hidden">• Máy tính: W/S hoặc ↑/↓ để đi, A/D bước ngang, ←/→ để xoay.</li>
          </ul>
          <button
            type="button"
            onClick={() => startTourAt(0)}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-accent px-3.5 py-1.5 font-semibold text-white hover:bg-accent/90 sm:px-4 sm:py-2"
          >
            <Headphones aria-hidden className="size-4" /> Bắt đầu tour có thuyết minh
          </button>
          {/* Below lg the corner credit would sit under the control bar, so it lives here. */}
          <p className="mt-3 text-[11px] text-ink-soft/80 lg:hidden">Mô hình 3D: Polyfork (polyfork.dev), CC BY 4.0</p>
        </div>
      )}

      {/* During the tour: which painting we are at. */}
      {touring && tour && (
        <div className="absolute left-1/2 top-12 w-[min(88vw,22rem)] -translate-x-1/2 rounded-xl bg-white/90 px-3 py-1.5 text-center sm:w-[min(92vw,24rem)] sm:rounded-2xl sm:px-4 sm:py-2.5 shadow-lg backdrop-blur lg:top-4 [@media(max-height:500px)]:top-3 [@media(max-height:500px)]:w-[min(60vw,24rem)] [@media(max-height:500px)]:py-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-accent sm:text-xs">
            Tour có thuyết minh · {tour.index + 1}/{total}
            {tour.paused ? " · Đang tạm dừng" : ""}
          </p>
          <p className="font-display text-base font-bold leading-snug sm:text-lg [@media(max-height:500px)]:text-base">{touring.artwork.title}</p>
          <p className="text-xs text-ink-soft sm:text-sm">
            {touring.artwork.artistName} ·{" "}
            <Link href={artworkPath(touring.artwork.code)} className="font-semibold text-accent hover:underline">
              Xem chi tiết
            </Link>
          </p>
        </div>
      )}

      {/* Subtitles */}
      {tour && (caption || noVietnameseVoice) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-16 flex flex-col items-center gap-1 px-3 sm:bottom-20">
          {caption && (
            <p
              aria-live="polite"
              className="max-w-2xl rounded-xl bg-black/70 px-3 py-1.5 text-center text-sm leading-relaxed text-white sm:px-4 sm:py-2 sm:text-lg [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-sm"
            >
              {caption}
            </p>
          )}
          {noVietnameseVoice && voiceOn && (
            <p className="rounded-full bg-black/55 px-3 py-1 text-xs text-white/85">
              Máy chưa có giọng đọc tiếng Việt nên đang hiện phụ đề.
            </p>
          )}
        </div>
      )}

      {/* Free-visit artwork panel */}
      {current && (
        <aside
          key={current.artwork.code}
          aria-label="Thông tin tác phẩm"
          className="absolute inset-x-2 bottom-16 max-h-[36vh] overflow-y-auto rounded-2xl bg-white/95 p-3.5 shadow-xl sm:bottom-20 sm:p-4 backdrop-blur sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-16 sm:max-h-[calc(100%-9rem)] sm:w-80"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              {themeLabel(current.artwork.theme)}
            </p>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Đóng"
              className="-m-1 rounded-full p-1 text-ink-soft hover:bg-wall-deep"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <h2 className="mt-1 font-display text-lg font-bold leading-snug sm:text-xl">{current.artwork.title}</h2>
          <p className="text-sm text-ink-soft">
            Người vẽ: <span className="font-semibold text-ink">{current.artwork.artistName}</span>
          </p>
          {current.note && (
            <p className="mt-3 border-l-4 border-frame pl-3 text-sm italic text-ink-soft">{current.note}</p>
          )}
          {current.artwork.description && <p className="mt-3 text-sm leading-relaxed">{current.artwork.description}</p>}
          {(current.artwork.narration || current.artwork.audioUrl) && (
            <div className="mt-3 space-y-2 rounded-xl bg-accent-soft/60 p-3">
              <NarrationPlayer audioUrl={current.artwork.audioUrl} text={current.artwork.narration} />
              {current.artwork.narration && (
                <p className="text-xs leading-relaxed text-ink-soft">{current.artwork.narration}</p>
              )}
            </div>
          )}
          {current.artwork.processFrames && (
            <button
              type="button"
              onClick={() => playProcess(current.index)}
              className="mt-3 flex items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-ink/85"
            >
              <Layers aria-hidden className="size-4" /> Xem quá trình vẽ trên tường
            </button>
          )}
          <Link
            href={artworkPath(current.artwork.code)}
            className="mt-3 block text-sm font-semibold text-accent hover:underline"
          >
            Mở trang tác phẩm (có mã QR)
          </Link>
        </aside>
      )}

      {finished && (
        <div className="absolute left-1/2 top-1/2 w-[min(88vw,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white/95 p-4 text-center sm:p-5 shadow-xl backdrop-blur">
          <p className="font-display text-lg font-bold sm:text-xl">Cảm ơn bạn đã tham quan!</p>
          <p className="mt-1 text-sm text-ink-soft">Bạn đã xem hết {total} bức tranh trong tour.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => startTourAt(0)}
              className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent/90"
            >
              Nghe lại từ đầu
            </button>
            <button
              type="button"
              onClick={() => setFinished(false)}
              className="rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold hover:bg-wall-deep"
            >
              Tự do dạo quanh
            </button>
          </div>
        </div>
      )}

      {/* Bottom controls */}
      {total > 0 && (
        <nav
          aria-label="Điều hướng tour"
          className="absolute inset-x-0 bottom-[max(0.5rem,env(safe-area-inset-bottom))] mx-auto flex w-fit max-w-[calc(100%-1rem)] items-center gap-0.5 rounded-full bg-white/90 p-1 shadow-lg sm:bottom-3 sm:gap-1 sm:p-1.5 backdrop-blur"
        >
          <ControlButton label="Tranh trước" onClick={() => step(-1)}>
            <ArrowLeft aria-hidden className="size-4" />
          </ControlButton>

          {tour ? (
            <>
              <button
                type="button"
                onClick={tour.paused ? resumeTour : pauseTour}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-accent/90 sm:px-4 sm:py-2 sm:text-sm"
              >
                {tour.paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
                {tour.paused ? "Tiếp tục" : "Tạm dừng"}
              </button>
              <ControlButton label={voiceOn ? "Tắt giọng đọc" : "Bật giọng đọc"} onClick={() => setVoiceOn((v) => !v)} iconOnly>
                {voiceOn ? <Volume2 aria-hidden className="size-4" /> : <VolumeX aria-hidden className="size-4" />}
              </ControlButton>
              <ControlButton label="Dừng tour" onClick={stopTour} iconOnly>
                <Square aria-hidden className="size-4" />
              </ControlButton>
            </>
          ) : (
            <>
              <span className="hidden min-w-14 text-center text-sm font-semibold tabular-nums sm:inline">
                {selected === null ? `${total} tranh` : `${selected + 1}/${total}`}
              </span>
              <button
                type="button"
                onClick={() => startTourAt(selected ?? 0)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-accent/90 sm:px-4 sm:py-2 sm:text-sm"
              >
                <Headphones aria-hidden className="size-4" /> Tour có thuyết minh
              </button>
            </>
          )}

          <ControlButton label="Tranh tiếp" onClick={() => step(1)}>
            <ArrowRight aria-hidden className="size-4" />
          </ControlButton>
        </nav>
      )}

      <p className="pointer-events-none absolute bottom-1 right-2 hidden text-[10px] text-white/50 lg:block">
        Mô hình 3D: Polyfork (polyfork.dev), CC BY 4.0
      </p>
    </div>
  );
}

/** A round control; the text label shows on wider screens, and is always the accessible name. */
function ControlButton({
  label,
  onClick,
  iconOnly = false,
  children,
}: {
  label: string;
  onClick: () => void;
  iconOnly?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm font-semibold hover:bg-wall-deep sm:px-3 sm:py-2"
    >
      {children}
      {!iconOnly && <span className="hidden lg:inline">{label}</span>}
    </button>
  );
}

function LoadingOverlay() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-wall">
      <p className="font-display text-lg font-semibold">Đang mở cửa phòng tranh…</p>
      <div className="h-2 w-56 overflow-hidden rounded-full bg-wall-deep">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(progress)}%` }} />
      </div>
      <p className="text-sm tabular-nums text-ink-soft">{Math.round(progress)}%</p>
    </div>
  );
}

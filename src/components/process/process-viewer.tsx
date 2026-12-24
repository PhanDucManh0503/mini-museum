"use client";

import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { END_HOLD_MS, FADE_MS, HOLD_MS } from "@/lib/process/timeline";
import { T } from "@/components/i18n/t";
import { useT } from "@/components/i18n/use-lang";

/**
 * Plays a work's drawing process: aligned photos stacked on top of each other, each step fading in
 * over the previous one (so the picture never flashes), looping. A slider jumps to any step.
 */
export function ProcessViewer({
  frames,
  width,
  height,
  title,
}: {
  frames: string[];
  width: number;
  height: number;
  title: string;
}) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const n = frames.length;
  const last = n - 1;
  // The posting form can take photos away while this plays: never point past the last one.
  const index = Math.min(at, last);
  const t = useT();

  useEffect(() => {
    if (!playing || n < 2) return;
    const delay = FADE_MS + (index === last ? END_HOLD_MS : HOLD_MS);
    const timer = setTimeout(() => setAt((index + 1) % n), delay);
    return () => clearTimeout(timer);
  }, [playing, index, n, last]);

  return (
    <div className="w-full">
      <div className="artwork-frame">
        <div className="relative overflow-hidden bg-white" style={{ aspectRatio: `${width} / ${height}` }}>
          {frames.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- stacked layers; also used with data URLs made in the browser
            <img
              key={i}
              src={src}
              alt={i === index ? t(`${title}: bước ${i + 1}/${n}`, `${title}: step ${i + 1} of ${n}`) : ""}
              aria-hidden={i !== index}
              className="absolute inset-0 size-full object-cover transition-opacity ease-in-out motion-reduce:transition-none"
              style={{ opacity: i <= index ? 1 : 0, transitionDuration: `${FADE_MS}ms` }}
            />
          ))}
          <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white sm:left-3 sm:top-3 sm:text-sm">
            {index === last ? (
              <T vi="Hoàn thành" en="Finished" />
            ) : (
              <T vi={`Bước ${index + 1}/${n}`} en={`Step ${index + 1}/${n}`} />
            )}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? t("Tạm dừng", "Pause") : t("Phát", "Play")}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-white hover:bg-ink/85"
        >
          {playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
        </button>
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          onChange={(e) => {
            setPlaying(false);
            setAt(Number(e.target.value));
          }}
          aria-label={t("Chọn bước", "Choose a step")}
          className="h-2 w-full cursor-pointer accent-accent"
        />
        <span className="w-14 shrink-0 text-right text-sm font-semibold tabular-nums">
          {index + 1}/{n}
        </span>
      </div>
    </div>
  );
}

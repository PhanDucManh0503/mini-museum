"use client";

import { Suspense, useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Canvas } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { ArrowLeft, ArrowRight, Footprints, Info, X } from "lucide-react";
import { NarrationPlayer } from "@/components/narration-player";
import { GalleryScene, useHoverCursorReset, type WalkRequest } from "@/components/gallery-3d/scene";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { themeLabel } from "@/lib/artworks/schema";
import { layoutHall } from "@/lib/gallery-3d/layout";
import { artworkPath } from "@/lib/site";

export type Gallery3DEntry = { artwork: PublicArtwork; note?: string };

export default function Gallery3D({ entries }: { entries: Gallery3DEntry[] }) {
  const layout = useMemo(() => layoutHall(entries), [entries]);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [walkTo, setWalkTo] = useState<WalkRequest | null>(null);
  const [showHelp, setShowHelp] = useState(true);
  const requestId = useRef(0);
  useHoverCursorReset();

  const goToPainting = useCallback(
    (index: number) => {
      const item = layout.items[index];
      if (!item) return;
      setSelected(index);
      setShowHelp(false);
      // Portrait phones see less width and the panel covers the bottom: stand further back and look slightly
      // down, so the whole painting shows above the panel.
      const narrow = window.matchMedia("(max-width: 639px)").matches;
      const back = narrow ? (item.side === "left" ? 1.3 : -1.3) : 0;
      setWalkTo({ ...item.view, z: item.view.z + back, pitch: narrow ? -0.16 : 0, id: ++requestId.current });
    },
    [layout],
  );

  const walk = useCallback((x: number, z: number) => {
    setSelected(null);
    setWalkTo({ x, z, id: ++requestId.current });
  }, []);

  const total = layout.items.length;
  const current = selected !== null ? layout.items[selected] : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#e9e2d4]">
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
            walkTo={walkTo}
            onHover={setHovered}
            onSelect={goToPainting}
            onWalk={walk}
          />
        </Suspense>
      </Canvas>

      <LoadingOverlay />

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-4">
        <Link
          href="/gallery"
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-sm font-medium shadow-sm backdrop-blur hover:bg-white"
        >
          <ArrowLeft aria-hidden className="size-4" /> Xem dạng danh sách
        </Link>
        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-sm font-medium shadow-sm backdrop-blur hover:bg-white"
          aria-expanded={showHelp}
        >
          <Info aria-hidden className="size-4" /> Cách tham quan
        </button>
      </div>

      {showHelp && (
        <div className="absolute left-1/2 top-16 w-[min(92vw,26rem)] -translate-x-1/2 rounded-2xl bg-white/92 p-4 text-sm shadow-lg backdrop-blur">
          <p className="font-display text-base font-semibold">Chào mừng đến phòng tranh</p>
          <ul className="mt-2 space-y-1 text-ink-soft">
            <li>• Kéo chuột hoặc vuốt để nhìn xung quanh.</li>
            <li>• Bấm xuống sàn để đi tới chỗ đó.</li>
            <li>• Bấm vào một bức tranh để đến gần và xem thông tin.</li>
            <li>• Máy tính: W/S hoặc ↑/↓ để đi, A/D bước ngang, ←/→ để xoay.</li>
          </ul>
          <button
            type="button"
            onClick={() => goToPainting(0)}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 font-semibold text-white hover:bg-accent/90"
          >
            <Footprints aria-hidden className="size-4" /> Bắt đầu tour
          </button>
        </div>
      )}

      {/* Artwork panel */}
      {current && (
        <aside
          key={current.artwork.code}
          aria-label="Thông tin tác phẩm"
          className="absolute inset-x-2 bottom-20 max-h-[38vh] overflow-y-auto rounded-2xl bg-white/95 p-4 shadow-xl backdrop-blur sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-16 sm:max-h-[calc(100%-9rem)] sm:w-80"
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
          <h2 className="mt-1 font-display text-xl font-bold leading-snug">{current.artwork.title}</h2>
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
          <Link
            href={artworkPath(current.artwork.code)}
            className="mt-3 inline-block text-sm font-semibold text-accent hover:underline"
          >
            Mở trang tác phẩm (có mã QR)
          </Link>
        </aside>
      )}

      {/* Tour controls */}
      {total > 0 && (
        <nav
          aria-label="Điều hướng tour"
          className="absolute inset-x-0 bottom-3 mx-auto flex w-fit items-center gap-2 rounded-full bg-white/90 p-1.5 shadow-lg backdrop-blur"
        >
          <button
            type="button"
            onClick={() => goToPainting(selected === null ? total - 1 : (selected - 1 + total) % total)}
            className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold hover:bg-wall-deep"
          >
            <ArrowLeft aria-hidden className="size-4" /> Tranh trước
          </button>
          <span className="min-w-14 text-center text-sm font-semibold tabular-nums">
            {selected === null ? `${total} tranh` : `${selected + 1}/${total}`}
          </span>
          <button
            type="button"
            onClick={() => goToPainting(selected === null ? 0 : (selected + 1) % total)}
            className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent/90"
          >
            {selected === null ? "Bắt đầu" : "Tranh tiếp"} <ArrowRight aria-hidden className="size-4" />
          </button>
        </nav>
      )}

      <p className="pointer-events-none absolute bottom-1 right-2 hidden text-[10px] text-ink-soft/80 sm:block">
        Mô hình 3D: Polyfork (polyfork.dev), CC BY 4.0
      </p>
    </div>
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

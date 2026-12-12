"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { ImageIcon, Layers, ZoomIn } from "lucide-react";
import { ProcessViewer } from "@/components/process/process-viewer";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { T } from "@/components/i18n/t";
import { useT } from "@/components/i18n/use-lang";

/**
 * The work in its frame; works with drawing-process photos can switch to the step-by-step reveal.
 * The frame stays below about 58% of the screen height on phones (so the text after it starts on the first
 * screen) and 78% on computers; tapping the picture opens it full size, where the phone's own pinch-zoom shows the strokes.
 */
export function ArtworkFigure({ artwork }: { artwork: PublicArtwork }) {
  const [showProcess, setShowProcess] = useState(false);
  const frames = artwork.processFrames;
  const t = useT();

  return (
    <figure
      style={{ "--ar": artwork.imageWidth / artwork.imageHeight } as CSSProperties}
      className="mx-auto w-[min(100%,calc(58svh*var(--ar)))] lg:w-[min(100%,calc(78vh*var(--ar)))]"
    >
      {showProcess && frames ? (
        <ProcessViewer frames={frames} width={artwork.imageWidth} height={artwork.imageHeight} title={artwork.title} />
      ) : (
        <a
          href={artwork.imageUrl}
          target="_blank"
          rel="noopener"
          aria-label={t(`Mở ảnh lớn của tác phẩm ${artwork.title}`, `Open a large picture of ${artwork.title}`)}
          className="artwork-frame block cursor-zoom-in"
        >
          <Image
            src={artwork.imageUrl}
            alt={artwork.title}
            width={artwork.imageWidth}
            height={artwork.imageHeight}
            sizes="(min-width: 1024px) 60vw, (min-width: 672px) 672px, 100vw"
            className="h-auto w-full"
            priority
          />
        </a>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        {frames && (
          <button
            type="button"
            onClick={() => setShowProcess((v) => !v)}
            aria-pressed={showProcess}
            className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-white/70 px-4 py-2 text-sm font-semibold hover:bg-white"
          >
            {showProcess ? (
              <>
                <ImageIcon aria-hidden className="size-4" /> <T vi="Xem tranh hoàn chỉnh" en="See the finished work" />
              </>
            ) : (
              <>
                <Layers aria-hidden className="size-4 text-accent" />{" "}
                <T
                  vi={`Xem quá trình vẽ · ${frames.length} bước`}
                  en={`See how it was drawn · ${frames.length} steps`}
                />
              </>
            )}
          </button>
        )}
        {!showProcess && (
          <a
            href={artwork.imageUrl}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-ink-soft hover:text-ink"
          >
            <ZoomIn aria-hidden className="size-4" /> <T vi="Phóng to xem nét vẽ" en="Zoom in on the lines" />
          </a>
        )}
      </div>
    </figure>
  );
}

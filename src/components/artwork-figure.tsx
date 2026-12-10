"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageIcon, Layers } from "lucide-react";
import { ProcessViewer } from "@/components/process/process-viewer";
import type { PublicArtwork } from "@/lib/artworks/schema";

/** The work in its frame; works with drawing-process photos can switch to the step-by-step reveal. */
export function ArtworkFigure({ artwork }: { artwork: PublicArtwork }) {
  const [showProcess, setShowProcess] = useState(false);
  const portrait = artwork.imageHeight > artwork.imageWidth;
  const frames = artwork.processFrames;

  return (
    <figure className={portrait ? "mx-auto w-full max-w-md" : "mx-auto w-full max-w-2xl lg:max-w-none"}>
      {showProcess && frames ? (
        <ProcessViewer frames={frames} width={artwork.imageWidth} height={artwork.imageHeight} title={artwork.title} />
      ) : (
        <div className="artwork-frame">
          <Image
            src={artwork.imageUrl}
            alt={artwork.title}
            width={artwork.imageWidth}
            height={artwork.imageHeight}
            sizes="(min-width: 1024px) 60vw, (min-width: 672px) 672px, 100vw"
            className="h-auto w-full"
            priority
          />
        </div>
      )}
      {frames && (
        <button
          type="button"
          onClick={() => setShowProcess((v) => !v)}
          aria-pressed={showProcess}
          className="mt-3 inline-flex items-center gap-2 rounded-full border border-ink/20 bg-white/70 px-4 py-2 text-sm font-semibold hover:bg-white"
        >
          {showProcess ? (
            <>
              <ImageIcon aria-hidden className="size-4" /> Xem tranh hoàn chỉnh
            </>
          ) : (
            <>
              <Layers aria-hidden className="size-4 text-accent" /> Xem quá trình vẽ · {frames.length} bước
            </>
          )}
        </button>
      )}
    </figure>
  );
}

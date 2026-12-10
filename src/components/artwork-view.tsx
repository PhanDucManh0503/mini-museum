import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { NarrationPlayer } from "@/components/narration-player";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { themeLabel } from "@/lib/artworks/schema";

/** A work shown large in its frame, with its details beside it. Used by the artwork page and the tour. */
export function ArtworkView({ artwork, aside }: { artwork: PublicArtwork; aside?: ReactNode }) {
  const portrait = artwork.imageHeight > artwork.imageWidth;

  return (
    <div className="grid items-start gap-6 sm:gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-10">
      <figure className={portrait ? "mx-auto w-full max-w-md" : "mx-auto w-full max-w-2xl lg:max-w-none"}>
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
      </figure>

      <div className="space-y-5 sm:space-y-6">
        <div>
          <Link
            href={`/gallery?theme=${artwork.theme}`}
            className="text-xs font-semibold uppercase tracking-wider text-accent hover:underline"
          >
            {themeLabel(artwork.theme)}
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold leading-tight sm:text-4xl">{artwork.title}</h1>
          <p className="mt-2 text-ink-soft">
            Người vẽ: <span className="font-semibold text-ink">{artwork.artistName}</span>
          </p>
        </div>

        {artwork.description && (
          <section aria-label="Giới thiệu tác phẩm">
            <p className="leading-relaxed">{artwork.description}</p>
          </section>
        )}

        {(artwork.narration || artwork.audioUrl) && (
          <section aria-labelledby="narration-heading" className="space-y-3 rounded-2xl bg-accent-soft/60 p-4 sm:p-5">
            <h2 id="narration-heading" className="font-display text-lg font-semibold">
              Thuyết minh
            </h2>
            <NarrationPlayer audioUrl={artwork.audioUrl} text={artwork.narration} />
            {artwork.narration && <p className="text-sm leading-relaxed text-ink-soft">{artwork.narration}</p>}
          </section>
        )}

        {aside}
      </div>
    </div>
  );
}

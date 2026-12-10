import Link from "next/link";
import type { ReactNode } from "react";
import { ArtworkFigure } from "@/components/artwork-figure";
import { NarrationPlayer } from "@/components/narration-player";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { mediumLabel, themeLabel } from "@/lib/artworks/schema";

/** A work shown large in its frame, with its details beside it. Used by the artwork page and the tour. */
export function ArtworkView({ artwork, aside }: { artwork: PublicArtwork; aside?: ReactNode }) {
  return (
    <div className="grid items-start gap-6 sm:gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-10">
      <ArtworkFigure artwork={artwork} />

      <div className="space-y-5 sm:space-y-6">
        <div>
          <Link
            href={`/gallery?theme=${artwork.theme}`}
            className="text-xs font-semibold uppercase tracking-wider text-accent hover:underline"
          >
            {themeLabel(artwork.theme)}
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold leading-tight sm:text-4xl">{artwork.title}</h1>
          <dl className="mt-2 space-y-0.5 text-ink-soft">
            <div>
              <dt className="inline">Người vẽ: </dt>
              <dd className="inline font-semibold text-ink">{artwork.artistName}</dd>
            </div>
            {artwork.medium && (
              <div>
                <dt className="inline">Chất liệu: </dt>
                <dd className="inline">
                  <Link href={`/gallery?medium=${artwork.medium}`} className="text-ink hover:underline">
                    {mediumLabel(artwork.medium)}
                  </Link>
                </dd>
              </div>
            )}
            {artwork.fandom && (
              <div>
                <dt className="inline">Nhân vật từ: </dt>
                <dd className="inline text-ink">{artwork.fandom}</dd>
              </div>
            )}
          </dl>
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

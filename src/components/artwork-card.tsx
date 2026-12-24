import Image from "next/image";
import Link from "next/link";
import { Layers } from "lucide-react";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { ArtistName } from "@/components/artist-name";
import { T } from "@/components/i18n/t";
import { artworkPath } from "@/lib/site";

export function ArtworkCard({ artwork, priority = false }: { artwork: PublicArtwork; priority?: boolean }) {
  return (
    <Link href={artworkPath(artwork.code)} className="group block">
      <div className="artwork-frame transition duration-300 group-hover:-translate-y-1">
        {/* Portrait frame: almost every work is a portrait-format sheet; landscape ones are letterboxed. */}
        <div className="relative aspect-[4/5] overflow-hidden bg-wall-deep">
          <Image
            src={artwork.imageUrl}
            alt={artwork.title}
            fill
            sizes="(min-width: 1024px) 25vw, 50vw"
            className="object-contain"
            priority={priority}
          />
          {artwork.processFrames && (
            <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white sm:left-2 sm:top-2 sm:text-xs">
              <Layers aria-hidden className="size-3" /> <T vi="Quá trình vẽ" en="Drawing steps" />
            </span>
          )}
        </div>
      </div>
      <div className="mt-2 px-0.5 sm:mt-3 sm:px-1">
        <p className="truncate text-[0.65rem] font-semibold uppercase tracking-wider text-accent sm:text-xs">
          <T {...artwork.section.name} />
          {artwork.mediumName && (
            <span className="text-ink-soft">
              {" "}
              · <T {...artwork.mediumName} />
            </span>
          )}
        </p>
        <h3 className="mt-0.5 font-display text-base font-semibold leading-snug group-hover:underline sm:text-lg">
          {artwork.title}
        </h3>
        <p className="text-xs text-ink-soft sm:text-sm">
          <ArtistName name={artwork.artistName} />
        </p>
      </div>
    </Link>
  );
}

export function ArtworkGrid({ artworks }: { artworks: PublicArtwork[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4">
      {artworks.map((artwork, i) => (
        <li key={artwork.code}>
          <ArtworkCard artwork={artwork} priority={i < 4} />
        </li>
      ))}
    </ul>
  );
}

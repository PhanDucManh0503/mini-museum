import Image from "next/image";
import Link from "next/link";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { themeLabel } from "@/lib/artworks/schema";
import { artworkPath } from "@/lib/site";

export function ArtworkCard({ artwork, priority = false }: { artwork: PublicArtwork; priority?: boolean }) {
  return (
    <Link href={artworkPath(artwork.code)} className="group block">
      <div className="artwork-frame transition duration-300 group-hover:-translate-y-1">
        <div className="relative aspect-[4/3] overflow-hidden bg-wall-deep">
          <Image
            src={artwork.imageUrl}
            alt={artwork.title}
            fill
            sizes="(min-width: 1024px) 33vw, 50vw"
            className="object-contain"
            priority={priority}
          />
        </div>
      </div>
      <div className="mt-2 px-0.5 sm:mt-3 sm:px-1">
        <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-accent sm:text-xs">{themeLabel(artwork.theme)}</p>
        <h3 className="mt-0.5 font-display text-base font-semibold leading-snug group-hover:underline sm:text-lg">
          {artwork.title}
        </h3>
        <p className="text-xs text-ink-soft sm:text-sm">{artwork.artistName}</p>
      </div>
    </Link>
  );
}

export function ArtworkGrid({ artworks }: { artworks: PublicArtwork[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-3">
      {artworks.map((artwork, i) => (
        <li key={artwork.code}>
          <ArtworkCard artwork={artwork} priority={i < 3} />
        </li>
      ))}
    </ul>
  );
}

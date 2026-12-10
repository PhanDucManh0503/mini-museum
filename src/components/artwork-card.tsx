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
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-contain"
            priority={priority}
          />
        </div>
      </div>
      <div className="mt-3 px-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">{themeLabel(artwork.theme)}</p>
        <h3 className="mt-0.5 font-display text-lg font-semibold leading-snug group-hover:underline">
          {artwork.title}
        </h3>
        <p className="text-sm text-ink-soft">{artwork.artistName}</p>
      </div>
    </Link>
  );
}

export function ArtworkGrid({ artworks }: { artworks: PublicArtwork[] }) {
  return (
    <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
      {artworks.map((artwork, i) => (
        <li key={artwork.code}>
          <ArtworkCard artwork={artwork} priority={i < 3} />
        </li>
      ))}
    </ul>
  );
}

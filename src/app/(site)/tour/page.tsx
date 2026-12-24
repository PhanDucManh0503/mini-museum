import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footprints } from "lucide-react";
import { ArtistName } from "@/components/artist-name";
import { T } from "@/components/i18n/t";
import { getTour } from "@/lib/artworks/repository";

export const metadata: Metadata = {
  title: "Tham quan theo tour",
  description: "Đi qua các tác phẩm theo thứ tự được sắp xếp sẵn, có thuyết minh cho tranh lịch sử.",
};

export default async function TourPage() {
  const tour = await getTour();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent sm:text-sm sm:tracking-[0.2em]">
        <T vi="Tham quan theo tour" en="Guided tour" />
      </p>
      <h1 className="mt-2 font-display text-[1.75rem] font-bold leading-tight sm:text-4xl">
        <T vi={tour.title} en={tour.titleEn ?? tour.title} enLang={tour.titleEn ? "en" : "vi"} />
      </h1>
      {tour.intro && (
        <p className="mt-3 text-base text-ink-soft sm:mt-4 sm:text-lg">
          <T vi={tour.intro} en={tour.introEn ?? tour.intro} enLang={tour.introEn ? "en" : "vi"} />
        </p>
      )}

      {tour.stops.length > 0 ? (
        <>
          <Link
            href="/tour/1"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-accent px-6 py-2.5 sm:mt-8 sm:py-3 font-semibold text-white shadow-sm transition hover:bg-accent/90"
          >
            <Footprints aria-hidden className="size-5" /> <T vi="Bắt đầu tour" en="Start the tour" />
          </Link>

          <ol className="mt-8 space-y-2 sm:mt-12 sm:space-y-3">
            {tour.stops.map((stop) => (
              <li key={stop.artwork.code}>
                <Link
                  href={`/tour/${stop.step}`}
                  className="flex items-center gap-3 rounded-xl border border-ink/10 bg-white/60 p-2.5 sm:gap-4 sm:rounded-2xl sm:p-3 transition hover:bg-white"
                >
                  <span className="w-6 shrink-0 text-center font-display text-lg font-bold text-accent sm:w-8 sm:text-xl">{stop.step}</span>
                  <Image
                    src={stop.artwork.imageUrl}
                    alt=""
                    width={80}
                    height={60}
                    className="h-12 w-16 shrink-0 rounded object-cover sm:h-15 sm:w-20"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold sm:text-base">{stop.artwork.title}</span>
                    <span className="block text-xs text-ink-soft sm:text-sm">
                      <ArtistName name={stop.artwork.artistName} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="mt-8 text-ink-soft">
          <T
            vi="Tour đang được chuẩn bị. Mời bạn xem các tác phẩm trong khu triển lãm."
            en="The tour is being prepared. Meanwhile, see the works in the exhibition."
          />
        </p>
      )}
    </div>
  );
}

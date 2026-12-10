import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footprints } from "lucide-react";
import { getTour } from "@/lib/artworks/repository";

export const metadata: Metadata = {
  title: "Tham quan theo tour",
  description: "Đi qua các tác phẩm theo thứ tự được sắp xếp sẵn, có thuyết minh cho tranh lịch sử.",
};

export default async function TourPage() {
  const tour = await getTour();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">Tham quan theo tour</p>
      <h1 className="mt-2 font-display text-4xl font-bold leading-tight">{tour.title}</h1>
      {tour.intro && <p className="mt-4 text-lg text-ink-soft">{tour.intro}</p>}

      {tour.stops.length > 0 ? (
        <>
          <Link
            href="/tour/1"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-accent/90"
          >
            <Footprints aria-hidden className="size-5" /> Bắt đầu tour
          </Link>

          <ol className="mt-12 space-y-3">
            {tour.stops.map((stop) => (
              <li key={stop.artwork.code}>
                <Link
                  href={`/tour/${stop.step}`}
                  className="flex items-center gap-4 rounded-2xl border border-ink/10 bg-white/60 p-3 transition hover:bg-white"
                >
                  <span className="w-8 shrink-0 text-center font-display text-xl font-bold text-accent">{stop.step}</span>
                  <Image
                    src={stop.artwork.imageUrl}
                    alt=""
                    width={80}
                    height={60}
                    className="h-15 w-20 shrink-0 rounded object-cover"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">{stop.artwork.title}</span>
                    <span className="block text-sm text-ink-soft">{stop.artwork.artistName}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="mt-8 text-ink-soft">Tour đang được chuẩn bị. Mời bạn xem các tác phẩm trong khu triển lãm.</p>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, List } from "lucide-react";
import { ArtworkView } from "@/components/artwork-view";
import { TourKeys } from "@/components/tour-keys";
import { getTour } from "@/lib/artworks/repository";
import { artworkPath } from "@/lib/site";

/** Same reasoning as /artworks/[code]: the page is the one stop in the URL, and a bad step must be a real 404. */
export const instant = false;

export async function generateStaticParams() {
  const tour = await getTour();
  // Cache Components needs at least one param; step 1 always exists or renders a 404.
  const steps = tour.stops.length > 0 ? tour.stops.map((s) => s.step) : [1];
  return steps.map((step) => ({ step: String(step) }));
}

async function loadStop(stepParam: string) {
  const tour = await getTour();
  const step = Number(stepParam);
  if (!Number.isInteger(step)) return null;
  const stop = tour.stops.find((s) => s.step === step);
  return stop ? { stop, total: tour.stops.length } : null;
}

export async function generateMetadata({ params }: PageProps<"/tour/[step]">): Promise<Metadata> {
  const found = await loadStop((await params).step);
  return found
    ? { title: `Tour ${found.stop.step}/${found.total}: ${found.stop.artwork.title}` }
    : { title: "Tour", robots: { index: false } };
}

export default async function TourStepPage({ params }: PageProps<"/tour/[step]">) {
  const found = await loadStop((await params).step);
  if (!found) notFound();

  const { stop, total } = found;
  const prev = stop.step > 1 ? `/tour/${stop.step - 1}` : null;
  const next = stop.step < total ? `/tour/${stop.step + 1}` : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <TourKeys prev={prev} next={next} />

      <div className="mb-8 flex items-center gap-4">
        <Link
          href="/tour"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"
        >
          <List aria-hidden className="size-4" /> Danh sách tour
        </Link>
        <div className="flex-1" aria-hidden>
          <div className="h-1.5 overflow-hidden rounded-full bg-wall-deep">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(stop.step / total) * 100}%` }} />
          </div>
        </div>
        <span className="text-sm font-semibold tabular-nums">
          {stop.step}/{total}
        </span>
      </div>

      {stop.note && (
        <p className="mb-8 border-l-4 border-frame pl-4 font-display text-lg italic text-ink-soft">{stop.note}</p>
      )}

      <ArtworkView
        artwork={stop.artwork}
        aside={
          <Link href={artworkPath(stop.artwork.code)} className="inline-block text-sm font-semibold text-accent hover:underline">
            Mở trang riêng của tác phẩm (có mã QR)
          </Link>
        }
      />

      <nav aria-label="Điều hướng tour" className="mt-12 flex items-center justify-between gap-4 border-t border-ink/10 pt-6">
        {prev ? (
          <Link
            href={prev}
            className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-white/60 px-5 py-2.5 font-semibold transition hover:bg-white"
          >
            <ArrowLeft aria-hidden className="size-5" /> Tranh trước
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={next}
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 font-semibold text-white transition hover:bg-accent/90"
          >
            Tranh tiếp theo <ArrowRight aria-hidden className="size-5" />
          </Link>
        ) : (
          <Link
            href="/gallery"
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 font-semibold text-white transition hover:bg-accent/90"
          >
            Kết thúc tour, xem tất cả tác phẩm <ArrowRight aria-hidden className="size-5" />
          </Link>
        )}
      </nav>
      <p className="mt-3 hidden text-center text-xs text-ink-soft sm:block">Mẹo: dùng phím ← → để chuyển tranh.</p>
    </div>
  );
}

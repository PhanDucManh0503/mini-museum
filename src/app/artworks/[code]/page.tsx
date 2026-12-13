import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, EyeOff } from "lucide-react";
import { ArtworkActions } from "@/components/artwork-actions";
import { ArtworkCard } from "@/components/artwork-card";
import { ArtworkView } from "@/components/artwork-view";
import { CountView } from "@/components/count-view";
import { ReportButton } from "@/components/report-button";
import { SrName } from "@/components/i18n/sr-name";
import { T } from "@/components/i18n/t";
import { TourKeys } from "@/components/tour-keys";
import { getArtworkByCode, getExhibitionOrder, listArtworks, listPublicCodes } from "@/lib/artworks/repository";
import { summarizeArtwork, themeText } from "@/lib/artworks/schema";
import { artworkPath } from "@/lib/site";

/**
 * The whole page is the one work named in the URL, so the page reads `params` at the top and may block on
 * navigation; known works are still prerendered by generateStaticParams, so QR scans load instantly. A wrong or
 * unpublished code gets its 404 status from src/proxy.ts: notFound() below still renders the page, but by then
 * Cache Components has already sent a 200.
 */
export const instant = false;

export async function generateStaticParams() {
  const codes = await listPublicCodes();
  return codes.map((code) => ({ code }));
}

export async function generateMetadata({ params }: PageProps<"/artworks/[code]">): Promise<Metadata> {
  const { code } = await params;
  const result = await getArtworkByCode(code);
  if (result.kind !== "found") {
    return { title: "Tác phẩm không còn trưng bày", robots: { index: false } };
  }
  const { artwork } = result;
  const description = artwork.description ?? summarizeArtwork(artwork);
  return {
    title: artwork.title,
    description,
    alternates: { canonical: artworkPath(artwork.code) },
    openGraph: {
      title: artwork.title,
      description,
      // Zalo and Facebook show neither WebP nor SVG, so the preview is a JPG made by `npm run images`.
      images: artwork.shareImageUrl
        ? [{ url: artwork.shareImageUrl, width: 1200, height: 630, alt: artwork.title }]
        : [{ url: artwork.imageUrl, width: artwork.imageWidth, height: artwork.imageHeight, alt: artwork.title }],
    },
  };
}

export default async function ArtworkPage({ params }: PageProps<"/artworks/[code]">) {
  const { code } = await params;
  const result = await getArtworkByCode(code);

  if (result.kind === "not_found") notFound();
  if (result.kind === "unavailable") return <Unavailable reason={result.reason} />;

  const { artwork } = result;
  const [order, sameSection] = await Promise.all([getExhibitionOrder(), listArtworks({ theme: artwork.theme })]);
  const at = order.findIndex((e) => e.artwork.code === artwork.code);
  const entry = order[at];
  const prev = order[at - 1];
  const next = order[at + 1];
  const related = sameSection.filter((a) => a.code !== artwork.code).slice(0, 4);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:py-10">
      <TourKeys prev={prev ? artworkPath(prev.artwork.code) : null} next={next ? artworkPath(next.artwork.code) : null} />
      <CountView code={artwork.code} />

      <ArtworkView
        artwork={artwork}
        eyebrow={
          entry && <T vi={`Tranh số ${entry.number}/${order.length}`} en={`Work ${entry.number} of ${order.length}`} />
        }
        actions={
          <>
            <ArtworkActions code={artwork.code} title={artwork.title} />
            <ReportButton code={artwork.code} />
          </>
        }
      />

      {/* Next and previous in hanging order, so the phone walks along the wall with the visitor. Sticky on phones. */}
      {entry && <SrName id="neighbours-name" vi="Tranh trước và sau" en="Previous and next work" />}
      {entry && (
        <nav
          aria-labelledby="neighbours-name"
          className="sticky bottom-0 z-10 -mx-4 mt-8 grid grid-cols-2 gap-3 border-t border-ink/10 bg-wall/95 px-4 py-2.5 backdrop-blur pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:mt-12 sm:bg-transparent sm:px-0 sm:pt-6 sm:pb-0 sm:backdrop-blur-none"
        >
          {prev ? (
            <NeighbourLink href={artworkPath(prev.artwork.code)} number={prev.number} title={prev.artwork.title} dir="prev" />
          ) : (
            <span />
          )}
          {next ? (
            <NeighbourLink href={artworkPath(next.artwork.code)} number={next.number} title={next.artwork.title} dir="next" />
          ) : (
            <Link
              href="/gallery"
              className="flex items-center justify-end gap-2 rounded-2xl bg-accent px-4 py-2 text-right text-sm font-semibold text-white"
            >
              <T vi="Hết triển lãm, xem tất cả" en="End of the exhibition, see all" /> <ArrowRight aria-hidden className="size-4 shrink-0" />
            </Link>
          )}
        </nav>
      )}

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-12 sm:mt-16">
          <h2 id="related-heading" className="mb-4 font-display text-xl font-bold sm:mb-6 sm:text-2xl">
            <T
              vi={`Cùng khu ${themeText(artwork.theme).vi}`}
              en={`More from the ${themeText(artwork.theme).en} section`}
            />
          </h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4">
            {related.map((a) => (
              <li key={a.code}>
                <ArtworkCard artwork={a} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function NeighbourLink({ href, number, title, dir }: { href: string; number: number; title: string; dir: "prev" | "next" }) {
  const next = dir === "next";
  return (
    <Link
      href={href}
      rel={dir}
      className={`flex min-w-0 items-center gap-2 rounded-2xl px-3 py-1.5 transition sm:px-4 sm:py-2.5 ${
        next ? "justify-end bg-accent text-right text-white hover:bg-accent/90" : "border border-ink/15 bg-white/60 hover:bg-white"
      }`}
    >
      {!next && <ArrowLeft aria-hidden className="size-4 shrink-0" />}
      <span className="min-w-0">
        <span className={`block text-xs ${next ? "text-white/80" : "text-ink-soft"}`}>
          {next ? <T vi="Tranh tiếp" en="Next" /> : <T vi="Tranh trước" en="Previous" />} ·{" "}
          <T vi={`số ${number}`} en={`no. ${number}`} />
        </span>
        <span className="block truncate text-sm font-semibold">{title}</span>
      </span>
      {next && <ArrowRight aria-hidden className="size-4 shrink-0" />}
    </Link>
  );
}

/** Shown for links and printed QR codes of works that were taken off display. */
function Unavailable({ reason }: { reason: "hidden" | "removed" }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <EyeOff aria-hidden className="size-10 text-ink-soft" />
      <h1 className="mt-4 font-display text-3xl font-bold">
        <T vi="Tác phẩm này hiện không được trưng bày" en="This work is not on display" />
      </h1>
      <p className="mt-3 text-ink-soft">
        {reason === "removed" ? (
          <T vi="Tác phẩm đã được gỡ khỏi triển lãm." en="It has been taken out of the exhibition." />
        ) : (
          <T
            vi="Tác phẩm đang tạm ẩn và có thể sẽ được trưng bày lại sau."
            en="It is hidden for now and may be shown again later."
          />
        )}{" "}
        <T vi="Mời bạn xem các tác phẩm khác trong triển lãm." en="Have a look at the other works in the exhibition." />
      </p>
      <Link
        href="/gallery"
        className="mt-8 rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
      >
        <T vi="Về khu triển lãm" en="Back to the exhibition" />
      </Link>
    </div>
  );
}

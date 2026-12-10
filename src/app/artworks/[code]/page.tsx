import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EyeOff } from "lucide-react";
import { ArtworkCard } from "@/components/artwork-card";
import { ArtworkView } from "@/components/artwork-view";
import { QrPanel } from "@/components/qr-panel";
import { getArtworkByCode, listArtworks, listPublicCodes } from "@/lib/artworks/repository";
import { themeLabel } from "@/lib/artworks/schema";
import { artworkPath } from "@/lib/site";

/**
 * The whole page is the one work named in the URL, and a wrong or unpublished code must return a real 404
 * (a Suspense boundary would stream it as 200). So the page reads `params` at the top and may block on
 * navigation; known works are still prerendered by generateStaticParams, so QR scans load instantly.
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
  const description =
    artwork.description ?? `Tranh ${themeLabel(artwork.theme).toLowerCase()} của ${artwork.artistName}.`;
  return {
    title: artwork.title,
    description,
    alternates: { canonical: artworkPath(artwork.code) },
    openGraph: {
      title: artwork.title,
      description,
      images: [{ url: artwork.imageUrl, width: artwork.imageWidth, height: artwork.imageHeight }],
    },
  };
}

export default async function ArtworkPage({ params }: PageProps<"/artworks/[code]">) {
  const { code } = await params;
  const result = await getArtworkByCode(code);

  if (result.kind === "not_found") notFound();
  if (result.kind === "unavailable") return <Unavailable reason={result.reason} />;

  const { artwork } = result;
  const related = (await listArtworks({ theme: artwork.theme }))
    .filter((a) => a.code !== artwork.code)
    .slice(0, 3);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <nav aria-label="Vị trí" className="mb-6 text-sm text-ink-soft">
        <Link href="/gallery" className="hover:underline">
          Triển lãm
        </Link>{" "}
        /{" "}
        <Link href={`/gallery?theme=${artwork.theme}`} className="hover:underline">
          {themeLabel(artwork.theme)}
        </Link>
      </nav>

      <ArtworkView artwork={artwork} aside={<QrPanel code={artwork.code} title={artwork.title} />} />

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-12 sm:mt-16">
          <h2 id="related-heading" className="mb-4 font-display text-xl font-bold sm:mb-6 sm:text-2xl">
            Cùng khu {themeLabel(artwork.theme)}
          </h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-3">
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

/** Shown for links and printed QR codes of works that were taken off display. */
function Unavailable({ reason }: { reason: "hidden" | "removed" }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <EyeOff aria-hidden className="size-10 text-ink-soft" />
      <h1 className="mt-4 font-display text-3xl font-bold">Tác phẩm này hiện không được trưng bày</h1>
      <p className="mt-3 text-ink-soft">
        {reason === "removed"
          ? "Tác phẩm đã được gỡ khỏi triển lãm."
          : "Tác phẩm đang tạm ẩn và có thể sẽ được trưng bày lại sau."}{" "}
        Mời bạn xem các tác phẩm khác trong triển lãm.
      </p>
      <Link
        href="/gallery"
        className="mt-8 rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
      >
        Về khu triển lãm
      </Link>
    </div>
  );
}

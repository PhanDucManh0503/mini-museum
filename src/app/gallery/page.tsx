import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { ArtworkGrid } from "@/components/artwork-card";
import { listArtworks } from "@/lib/artworks/repository";
import {
  MEDIUMS,
  THEMES,
  isMediumId,
  isThemeId,
  mediumLabel,
  themeLabel,
  type MediumId,
  type ThemeId,
} from "@/lib/artworks/schema";

export const metadata: Metadata = {
  title: "Triển lãm",
  description: "Tất cả tác phẩm đang trưng bày, lọc theo thể loại, chất liệu hoặc tìm theo tên tranh.",
};

type Filter = { theme?: ThemeId; medium?: MediumId; q?: string };

/** Link to the gallery with this filter; undefined fields are left out of the URL. */
function galleryHref({ theme, medium, q }: Filter): string {
  const params = new URLSearchParams({ ...(theme && { theme }), ...(medium && { medium }), ...(q && { q }) });
  const query = params.toString();
  return query ? `/gallery?${query}` : "/gallery";
}

function readFilter(sp: Record<string, string | string[] | undefined>): Filter {
  const theme = typeof sp.theme === "string" && isThemeId(sp.theme) ? sp.theme : undefined;
  const medium = typeof sp.medium === "string" && isMediumId(sp.medium) ? sp.medium : undefined;
  const q = typeof sp.q === "string" && sp.q.trim() ? sp.q.trim().slice(0, 100) : undefined;
  return { theme, medium, q };
}

export default function GalleryPage({ searchParams }: PageProps<"/gallery">) {
  const filter = searchParams.then(readFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="font-display text-2xl font-bold sm:text-4xl">Triển lãm</h1>
      <p className="mt-1.5 text-sm text-ink-soft sm:mt-2 sm:text-base">Chọn một khu trưng bày, lọc theo chất liệu hoặc tìm theo tên tranh, nhân vật, người vẽ.</p>
      <Suspense fallback={<GallerySkeleton />}>
        <GalleryResults filter={filter} />
      </Suspense>
    </div>
  );
}

async function GalleryResults({ filter }: { filter: Promise<Filter> }) {
  const { theme, medium, q } = await filter;
  const artworks = await listArtworks({ theme, medium, q });

  return (
    <>
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2.5">
          <nav
            aria-label="Lọc theo thể loại"
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          >
            <ThemeChip href={galleryHref({ medium, q })} active={!theme} label="Tất cả" />
            {THEMES.map((t) => (
              <ThemeChip key={t.id} href={galleryHref({ theme: t.id, medium, q })} active={theme === t.id} label={t.label} />
            ))}
          </nav>
          <nav
            aria-label="Lọc theo chất liệu"
            className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          >
            <span className="shrink-0 text-xs font-semibold text-ink-soft">Chất liệu:</span>
            {MEDIUMS.map((m) => (
              <ThemeChip
                key={m.id}
                small
                // Clicking the active medium again clears it.
                href={galleryHref({ theme, medium: medium === m.id ? undefined : m.id, q })}
                active={medium === m.id}
                label={m.label}
              />
            ))}
          </nav>
        </div>
        <form action="/gallery" role="search" className="flex w-full items-center gap-2 lg:max-w-sm">
          {theme && <input type="hidden" name="theme" value={theme} />}
          {medium && <input type="hidden" name="medium" value={medium} />}
          <label htmlFor="q" className="sr-only">
            Tìm tác phẩm
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Tên tranh, nhân vật, người vẽ…"
            className="w-full rounded-full border border-ink/15 bg-white px-4 py-2 text-[16px] placeholder:text-ink-soft/70 sm:text-sm"
          />
          <button
            type="submit"
            aria-label="Tìm"
            className="rounded-full bg-ink p-2.5 text-white transition hover:bg-ink/85"
          >
            <Search aria-hidden className="size-4" />
          </button>
        </form>
      </div>

      <p className="mt-6 text-sm text-ink-soft" aria-live="polite">
        {artworks.length} tác phẩm
        {theme ? ` trong khu ${themeLabel(theme)}` : ""}
        {medium ? `, vẽ bằng ${mediumLabel(medium).toLowerCase()}` : ""}
        {q ? ` khớp với “${q}”` : ""}
      </p>

      <div className="mt-6">
        {artworks.length > 0 ? (
          <ArtworkGrid artworks={artworks} />
        ) : (
          <div className="rounded-2xl border border-dashed border-ink/20 px-6 py-16 text-center text-ink-soft">
            Chưa có tác phẩm nào phù hợp.{" "}
            <Link href="/gallery" className="font-semibold text-accent hover:underline">
              Xem tất cả tác phẩm
            </Link>
          </div>
        )}
      </div>
    </>
  );
}

function ThemeChip({ href, active, label, small }: { href: string; active: boolean; label: string; small?: boolean }) {
  const size = small ? "px-3 py-1 text-xs sm:text-sm" : "px-3.5 py-1.5 text-sm sm:px-4 sm:py-2";
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={
        active
          ? `shrink-0 whitespace-nowrap rounded-full bg-ink font-semibold text-white ${size}`
          : `shrink-0 whitespace-nowrap rounded-full border border-ink/15 bg-white/60 font-medium text-ink-soft hover:bg-white hover:text-ink ${size}`
      }
    >
      {label}
    </Link>
  );
}

function GallerySkeleton() {
  return (
    <div className="mt-6 animate-pulse">
      <div className="h-9 w-2/3 rounded-full bg-wall-deep" />
      <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="aspect-[4/5] rounded bg-wall-deep" />
        ))}
      </div>
    </div>
  );
}

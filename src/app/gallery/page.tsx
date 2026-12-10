import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { ArtworkGrid } from "@/components/artwork-card";
import { listArtworks } from "@/lib/artworks/repository";
import { THEMES, isThemeId, themeLabel, type ThemeId } from "@/lib/artworks/schema";

export const metadata: Metadata = {
  title: "Triển lãm",
  description: "Tất cả tác phẩm đang trưng bày, lọc theo chủ đề hoặc tìm theo tên tranh.",
};

type Filter = { theme?: ThemeId; q?: string };

function readFilter(sp: Record<string, string | string[] | undefined>): Filter {
  const theme = typeof sp.theme === "string" && isThemeId(sp.theme) ? sp.theme : undefined;
  const q = typeof sp.q === "string" && sp.q.trim() ? sp.q.trim().slice(0, 100) : undefined;
  return { theme, q };
}

export default function GalleryPage({ searchParams }: PageProps<"/gallery">) {
  const filter = searchParams.then(readFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-bold">Triển lãm</h1>
      <p className="mt-2 text-ink-soft">Chọn một khu trưng bày hoặc tìm theo tên tranh, chủ đề, tên người vẽ.</p>
      <Suspense fallback={<GallerySkeleton />}>
        <GalleryResults filter={filter} />
      </Suspense>
    </div>
  );
}

async function GalleryResults({ filter }: { filter: Promise<Filter> }) {
  const { theme, q } = await filter;
  const artworks = await listArtworks({ theme, q });

  return (
    <>
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Lọc theo chủ đề" className="flex flex-wrap gap-2">
          <ThemeChip href={q ? `/gallery?q=${encodeURIComponent(q)}` : "/gallery"} active={!theme} label="Tất cả" />
          {THEMES.map((t) => {
            const params = new URLSearchParams({ theme: t.id, ...(q ? { q } : {}) });
            return <ThemeChip key={t.id} href={`/gallery?${params}`} active={theme === t.id} label={t.label} />;
          })}
        </nav>
        <form action="/gallery" role="search" className="flex w-full max-w-sm items-center gap-2">
          {theme && <input type="hidden" name="theme" value={theme} />}
          <label htmlFor="q" className="sr-only">
            Tìm tác phẩm
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Tên tranh, chủ đề, người vẽ…"
            className="w-full rounded-full border border-ink/15 bg-white px-4 py-2 text-sm placeholder:text-ink-soft/70"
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

function ThemeChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={
        active
          ? "rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white"
          : "rounded-full border border-ink/15 bg-white/60 px-4 py-1.5 text-sm font-medium text-ink-soft hover:bg-white hover:text-ink"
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
      <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="aspect-[4/3] rounded bg-wall-deep" />
        ))}
      </div>
    </div>
  );
}

import Link from "next/link";
import { ArrowRight, Footprints } from "lucide-react";
import { ArtworkGrid } from "@/components/artwork-card";
import { listArtworks } from "@/lib/artworks/repository";
import { THEMES } from "@/lib/artworks/schema";
import { SITE_TAGLINE } from "@/lib/site";

export default async function HomePage() {
  const artworks = await listArtworks();
  const countByTheme = new Map<string, number>();
  for (const a of artworks) countByTheme.set(a.theme, (countByTheme.get(a.theme) ?? 0) + 1);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="py-14 sm:py-20">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">{SITE_TAGLINE}</p>
        <h1 className="mt-3 max-w-3xl font-display text-4xl font-bold leading-tight sm:text-6xl">
          Những bức tranh của học sinh, trưng bày mọi lúc, mọi nơi
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-ink-soft">
          Đi theo tour được sắp xếp sẵn hoặc tự chọn tác phẩm mình thích. Mỗi bức tranh có một mã QR riêng để mở ngay
          trên điện thoại.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/tour"
            className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-accent/90"
          >
            <Footprints aria-hidden className="size-5" /> Bắt đầu tham quan
          </Link>
          <Link
            href="/gallery"
            className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-white/60 px-6 py-3 font-semibold transition hover:bg-white"
          >
            Xem tất cả tác phẩm <ArrowRight aria-hidden className="size-5" />
          </Link>
        </div>
      </section>

      <section aria-labelledby="themes-heading" className="py-6">
        <h2 id="themes-heading" className="font-display text-2xl font-bold">
          Các khu trưng bày
        </h2>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {THEMES.map((theme) => (
            <li key={theme.id}>
              <Link
                href={`/gallery?theme=${theme.id}`}
                className="block rounded-2xl border border-ink/10 bg-white/60 px-4 py-5 transition hover:border-accent/40 hover:bg-white"
              >
                <span className="block font-semibold">{theme.label}</span>
                <span className="text-sm text-ink-soft">{countByTheme.get(theme.id) ?? 0} tác phẩm</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="latest-heading" className="py-10">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 id="latest-heading" className="font-display text-2xl font-bold">
            Tác phẩm mới
          </h2>
          <Link href="/gallery" className="text-sm font-semibold text-accent hover:underline">
            Xem tất cả
          </Link>
        </div>
        <ArtworkGrid artworks={artworks.slice(0, 6)} />
      </section>
    </div>
  );
}

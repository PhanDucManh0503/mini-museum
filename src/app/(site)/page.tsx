import Link from "next/link";
import { ArrowRight, Footprints } from "lucide-react";
import { ArtworkGrid } from "@/components/artwork-card";
import { T } from "@/components/i18n/t";
import { WorkCount } from "@/components/i18n/work-count";
import { listArtworks, listSections } from "@/lib/artworks/repository";
import { SITE_TAGLINE, SITE_TAGLINE_EN } from "@/lib/site";

export default async function HomePage() {
  const [artworks, sections] = await Promise.all([listArtworks(), listSections()]);
  const countByTheme = new Map<string, number>();
  for (const a of artworks) countByTheme.set(a.theme, (countByTheme.get(a.theme) ?? 0) + 1);
  // Sections with works on show, in the order admins set (DB.11).
  const shown = sections.filter((s) => countByTheme.has(s.id));

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="py-8 sm:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent sm:text-sm sm:tracking-[0.2em]">
          <T vi={SITE_TAGLINE} en={SITE_TAGLINE_EN} />
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-3xl font-bold leading-tight sm:text-6xl">
          <T
            vi="Những bức tranh của học sinh, trưng bày mọi lúc, mọi nơi"
            en="Students' drawings, on show anytime, anywhere"
          />
        </h1>
        <p className="mt-4 max-w-2xl text-base text-ink-soft sm:mt-5 sm:text-lg">
          <T
            vi="Đi theo tour được sắp xếp sẵn hoặc tự chọn tác phẩm mình thích. Mỗi bức tranh có một mã QR riêng để mở ngay trên điện thoại."
            en="Follow a ready-made tour or pick the works you like. Every drawing has its own QR code that opens it on your phone."
          />
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:gap-3">
          <Link
            href="/tour"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-2.5 font-semibold sm:py-3 text-white shadow-sm transition hover:bg-accent/90"
          >
            <Footprints aria-hidden className="size-5" /> <T vi="Bắt đầu tham quan" en="Start the tour" />
          </Link>
          <Link
            href="/gallery"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-ink/20 bg-white/60 px-6 py-2.5 font-semibold sm:py-3 transition hover:bg-white"
          >
            <T vi="Xem tất cả tác phẩm" en="See all works" /> <ArrowRight aria-hidden className="size-5" />
          </Link>
        </div>
      </section>

      <section aria-labelledby="themes-heading" className="py-6">
        <h2 id="themes-heading" className="font-display text-xl font-bold sm:text-2xl">
          <T vi="Các khu trưng bày" en="Sections" />
        </h2>
        <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:grid-cols-4 sm:gap-3">
          {shown.map((theme) => (
            <li key={theme.id}>
              <Link
                href={`/gallery?theme=${theme.id}`}
                className="block rounded-xl border border-ink/10 bg-white/60 px-3.5 py-3 sm:rounded-2xl sm:px-4 sm:py-5 transition hover:border-accent/40 hover:bg-white"
              >
                <span className="block text-sm font-semibold sm:text-base">
                  <T vi={theme.label} en={theme.en} />
                </span>
                <span className="text-xs text-ink-soft sm:text-sm">
                  <WorkCount count={countByTheme.get(theme.id) ?? 0} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="latest-heading" className="py-8 sm:py-10">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 id="latest-heading" className="font-display text-xl font-bold sm:text-2xl">
            <T vi="Tác phẩm mới" en="New works" />
          </h2>
          <Link href="/gallery" className="text-sm font-semibold text-accent hover:underline">
            <T vi="Xem tất cả" en="See all" />
          </Link>
        </div>
        <ArtworkGrid artworks={artworks.slice(0, 8)} />
      </section>
    </div>
  );
}

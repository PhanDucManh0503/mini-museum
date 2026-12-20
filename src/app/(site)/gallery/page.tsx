import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Image from "next/image";
import { ChevronRight, Search } from "lucide-react";
import { ArtworkGrid } from "@/components/artwork-card";
import { SrName } from "@/components/i18n/sr-name";
import { T } from "@/components/i18n/t";
import { WorkCount } from "@/components/i18n/work-count";
import { SectionPicture } from "@/components/section-picture";
import type { Text } from "@/lib/i18n/lang";
import { collectionSlug, planSection } from "@/lib/artworks/collections";
import { MediumIdSchema, mediumText, type MediumId } from "@/lib/artworks/mediums";
import { getExhibitionOrder, listArtworks, listMediums, listSections } from "@/lib/artworks/repository";
import type { ThemeId } from "@/lib/artworks/schema";
import { sectionCover } from "@/lib/artworks/section-cover";
import { sectionIntro } from "@/lib/artworks/section-intro";
import { SectionIdSchema, sectionOf, sectionText, type Section } from "@/lib/artworks/sections";
import { supabaseConfig } from "@/lib/supabase/server";
import { SearchInput } from "./search-input";

export const metadata: Metadata = {
  title: "Triển lãm",
  description: "Tất cả tác phẩm đang trưng bày, lọc theo thể loại, chất liệu hoặc tìm theo tên tranh.",
};

type Filter = { theme?: ThemeId; medium?: MediumId; collection?: string; q?: string };

/** Link to the gallery with this filter; undefined fields are left out of the URL. */
function galleryHref({ theme, medium, collection, q }: Filter): string {
  const params = new URLSearchParams({
    ...(theme && { theme }),
    ...(collection && theme && { bo: collection }),
    ...(medium && { medium }),
    ...(q && { q }),
  });
  const query = params.toString();
  return query ? `/gallery?${query}` : "/gallery";
}

function readFilter(sp: Record<string, string | string[] | undefined>): Filter {
  // Checked against the sections and mediums in GalleryResults: an unknown one shows the whole exhibition.
  const theme = SectionIdSchema.safeParse(sp.theme).success ? (sp.theme as string) : undefined;
  const medium = MediumIdSchema.safeParse(sp.medium).success ? (sp.medium as string) : undefined;
  const q = typeof sp.q === "string" && sp.q.trim() ? sp.q.trim().slice(0, 100) : undefined;
  // A collection only makes sense inside its section ("bo" = bộ sưu tập).
  const collection = theme && typeof sp.bo === "string" && /^[a-z0-9-]{1,60}$/.test(sp.bo) ? sp.bo : undefined;
  return { theme, medium, collection, q };
}

export default function GalleryPage({ searchParams }: PageProps<"/gallery">) {
  const filter = searchParams.then(readFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="font-display text-2xl font-bold sm:text-4xl">
        <T vi="Triển lãm" en="Exhibition" />
      </h1>
      <p className="mt-1.5 text-sm text-ink-soft sm:mt-2 sm:text-base">
        <T
          vi="Chọn một khu trưng bày, lọc theo chất liệu hoặc tìm theo tên tranh, nhân vật, người vẽ."
          en="Pick a section, filter by medium, or search by title, character or artist."
        />
      </p>
      <Suspense fallback={<GallerySkeleton />}>
        <GalleryResults filter={filter} />
      </Suspense>
    </div>
  );
}

/**
 * A section's collections: the same groups, names and room codes as its sub-rooms in the 3D gallery (planSection),
 * so "G.1 · Genshin Impact" means the same thing everywhere. Empty while the section fits in one room.
 */
async function sectionCollections(section: Section) {
  const entries = (await getExhibitionOrder()).filter((e) => e.artwork.theme === section.id);
  const name = { vi: section.label, en: section.en };
  const plan = planSection({ id: section.id, name, letter: section.letter }, entries);
  type Cover = (typeof entries)[number]["artwork"];
  const byCollection = new Map<string, { slug: string; name: Text; code: string; count: number; cover: Cover }>();
  for (const room of plan.subRooms) {
    if (!room.collection || byCollection.has(room.collection)) continue;
    // Counted like the filtered list below: every work of the collection, including one hung as the section's
    // main work in its own room.
    const count = entries.filter((e) => e.artwork.fandom && collectionSlug(e.artwork.fandom) === room.collection).length;
    byCollection.set(room.collection, { slug: room.collection, name: room.name, code: room.code, count, cover: room.entries[0].artwork });
  }
  return [...byCollection.values()];
}

/** What visitors read about the section they picked (DB.12), with its picture; nothing for a section without one. */
async function SectionHeader({ section }: { section: Section }) {
  const intro = sectionIntro(section);
  if (!intro) return null;
  const works = (await getExhibitionOrder()).filter((e) => e.artwork.theme === section.id).map((e) => e.artwork);
  const cover = sectionCover(section, works, supabaseConfig()?.url);
  return (
    <section aria-labelledby="section-intro-heading" className="mt-6 flex items-start gap-3 sm:gap-4">
      {cover && (
        <span className="relative block size-16 shrink-0 overflow-hidden rounded-xl bg-wall-deep sm:size-20">
          <SectionPicture cover={cover} sizes="80px" />
        </span>
      )}
      <div className="min-w-0 max-w-3xl">
        <h2 id="section-intro-heading" className="font-display text-lg font-bold sm:text-xl">
          <T vi={`Khu ${section.label}`} en={`The ${section.en} section`} />
        </h2>
        <p className="mt-1 text-sm text-ink-soft sm:text-base">
          <T {...intro} />
        </p>
      </div>
    </section>
  );
}

async function GalleryResults({ filter }: { filter: Promise<Filter> }) {
  const asked = await filter;
  const [sections, mediums, all] = await Promise.all([listSections(), listMediums(), listArtworks()]);
  const theme = sections.some((s) => s.id === asked.theme) ? asked.theme : undefined;
  const medium = mediums.some((m) => m.id === asked.medium) ? asked.medium : undefined;
  const { q } = asked;
  const collection = theme ? asked.collection : undefined;
  // Sections and mediums with works on show, in the admins' order: a new or emptied one gets no chip of its own.
  const withWorks = new Set(all.map((a) => a.theme));
  const chips = sections.filter((s) => withWorks.has(s.id) || s.id === theme);
  const drawnWith = new Set(all.map((a) => a.medium));
  const mediumChips = mediums.filter((m) => drawnWith.has(m.id) || m.id === medium);
  const [artworks, collections] = await Promise.all([
    listArtworks({ theme, medium, collection, q }),
    theme ? sectionCollections(sectionOf(sections, theme)) : Promise.resolve([]),
  ]);
  const themeText = (id: ThemeId) => sectionText(sections, id);
  const current = collections.find((c) => c.slug === collection);

  return (
    <>
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2.5">
          <SrName id="filter-theme-name" vi="Lọc theo thể loại" en="Filter by section" />
          <nav
            aria-labelledby="filter-theme-name"
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          >
            <ThemeChip href={galleryHref({ medium, q })} active={!theme} label={{ vi: "Tất cả", en: "All" }} />
            {chips.map((t) => (
              <ThemeChip
                key={t.id}
                href={galleryHref({ theme: t.id, medium, q })}
                active={theme === t.id}
                label={themeText(t.id)}
              />
            ))}
          </nav>
          {mediumChips.length > 0 && (
            <>
              <SrName id="filter-medium-name" vi="Lọc theo chất liệu" en="Filter by medium" />
              <nav
                aria-labelledby="filter-medium-name"
                className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
              >
                <span className="shrink-0 text-xs font-semibold text-ink-soft">
                  <T vi="Chất liệu:" en="Medium:" />
                </span>
                {mediumChips.map((m) => (
                  <ThemeChip
                    key={m.id}
                    small
                    // Clicking the active medium again clears it.
                    href={galleryHref({ theme, collection, medium: medium === m.id ? undefined : m.id, q })}
                    active={medium === m.id}
                    label={{ vi: m.label, en: m.en }}
                  />
                ))}
              </nav>
            </>
          )}
        </div>
        <form action="/gallery" role="search" className="flex w-full items-center gap-2 lg:max-w-sm">
          {theme && <input type="hidden" name="theme" value={theme} />}
          {collection && <input type="hidden" name="bo" value={collection} />}
          {medium && <input type="hidden" name="medium" value={medium} />}
          <label htmlFor="q" className="sr-only">
            <T vi="Tìm tác phẩm" en="Search works" />
          </label>
          <SearchInput defaultValue={q} />
          <button type="submit" className="rounded-full bg-ink p-2.5 text-white transition hover:bg-ink/85">
            <span className="sr-only">
              <T vi="Tìm" en="Search" />
            </span>
            <Search aria-hidden className="size-4" />
          </button>
        </form>
      </div>

      {theme && <SectionHeader section={sectionOf(sections, theme)} />}

      {theme && collections.length > 0 && (
        <nav aria-labelledby="collections-heading" className="mt-6">
          <h2 id="collections-heading" className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">
            <T
              vi={`Bộ sưu tập trong khu ${themeText(theme).vi}`}
              en={`Collections in the ${themeText(theme).en} section`}
            />
          </h2>
          <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {collections.map((c) => {
              const active = c.slug === collection;
              return (
                <li key={c.slug} className="shrink-0">
                  <Link
                    // Clicking the open collection again goes back to the whole section.
                    href={galleryHref({ theme, medium, collection: active ? undefined : c.slug, q })}
                    aria-current={active ? "page" : undefined}
                    className={`flex w-56 items-center gap-3 rounded-2xl border p-2 pr-3 transition ${
                      active ? "border-ink bg-ink text-white" : "border-ink/15 bg-white/60 hover:bg-white"
                    }`}
                  >
                    <Image
                      src={c.cover.imageUrl}
                      alt=""
                      width={56}
                      height={56}
                      sizes="56px"
                      className="size-14 shrink-0 rounded-lg bg-wall-deep object-cover"
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        <T {...c.name} />
                      </span>
                      <span className={`block text-xs ${active ? "text-white/75" : "text-ink-soft"}`}>
                        {c.code} · <WorkCount count={c.count} />
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {/* Where the visitor is: Triển lãm / Game / Genshin Impact. */}
      {current && theme && <SrName id="breadcrumb-name" vi="Vị trí" en="You are here" />}
      {current && theme && (
        <nav aria-labelledby="breadcrumb-name" className="mt-5 flex flex-wrap items-center gap-1 text-sm text-ink-soft">
          <Link href={galleryHref({ medium, q })} className="hover:text-ink hover:underline">
            <T vi="Triển lãm" en="Exhibition" />
          </Link>
          <ChevronRight aria-hidden className="size-3.5" />
          <Link href={galleryHref({ theme, medium, q })} className="hover:text-ink hover:underline">
            <T {...themeText(theme)} />
          </Link>
          <ChevronRight aria-hidden className="size-3.5" />
          <span aria-current="page" className="font-semibold text-ink">
            <T {...current.name} />
          </span>
        </nav>
      )}

      <p className="mt-6 text-sm text-ink-soft" aria-live="polite">
        <T
          vi={[
            `${artworks.length} tác phẩm`,
            current ? ` trong bộ sưu tập ${current.name.vi}` : theme ? ` trong khu ${themeText(theme).vi}` : "",
            medium ? `, vẽ bằng ${mediumText(mediums, medium).vi.toLowerCase()}` : "",
            q ? ` khớp với “${q}”` : "",
          ].join("")}
          en={[
            `${artworks.length} ${artworks.length === 1 ? "work" : "works"}`,
            current
              ? ` in the ${current.name.en} collection`
              : theme
                ? ` in the ${themeText(theme).en} section`
                : "",
            medium ? `, in ${mediumText(mediums, medium).en.toLowerCase()}` : "",
            q ? ` matching “${q}”` : "",
          ].join("")}
        />
      </p>

      <div className="mt-6">
        {artworks.length > 0 ? (
          <ArtworkGrid artworks={artworks} />
        ) : (
          <div className="rounded-2xl border border-dashed border-ink/20 px-6 py-16 text-center text-ink-soft">
            <T vi="Chưa có tác phẩm nào phù hợp." en="No works match." />{" "}
            <Link href="/gallery" className="font-semibold text-accent hover:underline">
              <T vi="Xem tất cả tác phẩm" en="See all works" />
            </Link>
          </div>
        )}
      </div>
    </>
  );
}

function ThemeChip({ href, active, label, small }: { href: string; active: boolean; label: Text; small?: boolean }) {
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
      <T {...label} />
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

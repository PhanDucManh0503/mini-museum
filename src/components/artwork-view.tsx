import Link from "next/link";
import type { ReactNode } from "react";
import { ArtistName } from "@/components/artist-name";
import { ArtworkFigure } from "@/components/artwork-figure";
import { NarrationPlayer } from "@/components/narration-player";
import { lookingPrompts } from "@/lib/artworks/looking";
import type { Medium } from "@/lib/artworks/mediums";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { T } from "@/components/i18n/t";

/**
 * A work with its label and everything behind it. Used by the artwork page (opened from the QR code on the
 * wall) and the tour. On phones the label comes first: the visitor is standing in front of the real drawing,
 * so the name and the story matter more than another copy of the picture. On wide screens the picture sits on
 * the left and the text on the right, as in a catalogue.
 */
export function ArtworkView({
  artwork,
  medium,
  eyebrow,
  actions,
  aside,
}: {
  artwork: PublicArtwork;
  /** The work's medium from repository.listMediums(), for its looking prompt; none without one. */
  medium?: Medium;
  /** Shown after the section name, e.g. "Tranh số 12/37". */
  eyebrow?: ReactNode;
  /** Buttons under the label (3D, share). */
  actions?: ReactNode;
  aside?: ReactNode;
}) {
  const prompts = lookingPrompts(artwork, medium);
  const paragraphs = artwork.description?.split(/\n\s*\n/).filter(Boolean) ?? [];
  // The English translation when there is one; otherwise the student's own words in both languages.
  const paragraphsEn = artwork.descriptionEn?.split(/\n\s*\n/).filter(Boolean) ?? paragraphs;

  return (
    <div className="grid items-start gap-5 sm:gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-6">
      {/* The label, in the usual museum order: title, artist, then what it is drawn with. */}
      <header className="lg:col-start-2 lg:row-start-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">
          {/* Underlined: next to grey text of about the same darkness, colour alone does not show it is a link. */}
          <Link
            href={`/gallery?theme=${artwork.theme}`}
            className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
          >
            <T {...artwork.section.name} />
          </Link>
          {eyebrow && <> · {eyebrow}</>}
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold leading-tight sm:text-4xl">{artwork.title}</h1>
        <dl className="mt-2 space-y-0.5 text-ink-soft">
          <div>
            <dt className="sr-only">
              <T vi="Người vẽ" en="Artist" />
            </dt>
            <dd className="text-lg font-semibold text-ink">
              <ArtistName name={artwork.artistName} />
            </dd>
          </div>
          {(artwork.mediumName || artwork.fandom) && (
            <div className="flex flex-wrap gap-x-2">
              {artwork.medium && artwork.mediumName && (
                <>
                  <dt className="sr-only">
                    <T vi="Chất liệu" en="Medium" />
                  </dt>
                  <dd>
                    <Link href={`/gallery?medium=${artwork.medium}`} className="hover:text-ink hover:underline">
                      <T {...artwork.mediumName} />
                    </Link>
                  </dd>
                </>
              )}
              {artwork.mediumName && artwork.fandom && <span aria-hidden>·</span>}
              {artwork.fandom && (
                <>
                  <dt className="sr-only">
                    <T vi="Nhân vật từ" en="Character from" />
                  </dt>
                  <dd>
                    <T vi={`Nhân vật từ ${artwork.fandom}`} en={`Character from ${artwork.fandom}`} />
                  </dd>
                </>
              )}
            </div>
          )}
        </dl>
        {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
      </header>

      <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <ArtworkFigure artwork={artwork} />
      </div>

      <div className="space-y-6 lg:col-start-2 lg:row-start-2">
        {(artwork.narration || artwork.audioUrl) && (
          <section aria-labelledby="narration-heading" className="space-y-3 rounded-2xl bg-accent-soft/60 p-4 sm:p-5">
            <h2 id="narration-heading" className="font-display text-lg font-semibold">
              <T vi="Thuyết minh" en="Narration" />
            </h2>
            <NarrationPlayer audioUrl={artwork.audioUrl} text={artwork.narration} textEn={artwork.narrationEn} />
            {artwork.narration && (
              <p className="text-sm leading-relaxed text-ink-soft">
                <T
                  vi={artwork.narration}
                  en={artwork.narrationEn ?? artwork.narration}
                  enLang={artwork.narrationEn ? "en" : "vi"}
                />
              </p>
            )}
          </section>
        )}

        {paragraphs.length > 0 && (
          <section aria-labelledby="about-heading" className="space-y-3">
            <h2 id="about-heading" className="font-display text-lg font-semibold">
              <T vi="Về bức tranh" en="About this work" />
            </h2>
            <T
              as="div"
              className="space-y-3"
              enLang={paragraphsEn === paragraphs ? "vi" : "en"}
              vi={paragraphs.map((p, i) => (
                <p key={i} className="leading-relaxed">
                  {p}
                </p>
              ))}
              en={paragraphsEn.map((p, i) => (
                <p key={i} className="leading-relaxed">
                  {p}
                </p>
              ))}
            />
          </section>
        )}

        <section aria-labelledby="looking-heading" className="space-y-3 border-l-4 border-frame pl-4">
          <h2 id="looking-heading" className="font-display text-lg font-semibold">
            <T vi="Nhìn kỹ hơn" en="Look closer" />
          </h2>
          {prompts.map((p) => (
            <p key={p.vi} className="leading-relaxed text-ink-soft">
              <T {...p} />
            </p>
          ))}
        </section>

        {aside}
      </div>
    </div>
  );
}

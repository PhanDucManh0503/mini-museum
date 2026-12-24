import type { ShownArtwork } from "./sources";

/** Lowercase, strip Vietnamese diacritics, and turn đ into d, so "canh dong" finds "Cánh đồng". */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

/**
 * Typed without diacritics ("voi"): ignore diacritics, so it finds "voi", "Võ", "với".
 * Typed with diacritics ("voi" vs "Võ"): the visitor meant that exact word, so match the diacritics too.
 */
export function searchMatcher(q: string | undefined): (text: string) => boolean {
  const query = q?.trim().toLowerCase().normalize("NFC");
  if (!query) return () => true;
  if (normalizeForSearch(query) !== query) {
    return (text) => text.toLowerCase().normalize("NFC").includes(query);
  }
  return (text) => normalizeForSearch(text).includes(query);
}

type Searched = Pick<
  ShownArtwork,
  "title" | "artistName" | "section" | "mediumName" | "fandom" | "description" | "descriptionEn"
>;

/**
 * Words a visitor may search for: title, artist, section, medium, the game/anime it comes from, description; in both
 * languages, since the page shows either. One line each, so a search never matches across two of them.
 */
export function searchText(a: Searched): string {
  return [
    a.title,
    a.artistName,
    a.section.name.vi,
    a.section.name.en,
    a.mediumName?.vi,
    a.mediumName?.en,
    a.fandom,
    a.description,
    a.descriptionEn,
  ]
    .filter(Boolean)
    .join("\n");
}

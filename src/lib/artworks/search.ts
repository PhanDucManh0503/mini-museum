/** Lowercase, strip Vietnamese diacritics, and turn đ into d, so "canh dong" finds "Cánh đồng". */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

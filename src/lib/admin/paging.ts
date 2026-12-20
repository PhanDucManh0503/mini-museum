/**
 * Paging for the admin lists: the page number lives in `?trang=N` (1-based) and the rows a page in `?so=N`, so a page
 * can be linked and reloaded.
 * A missing, broken or too large number falls back to a page that exists.
 */
export const PAGE_PARAM = "trang";

/** The page asked for in the address, 1 when there is none or it is not a whole number of at least 1. */
export function parsePage(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d{1,6}$/.test(value)) return 1;
  return Math.max(1, Number(value));
}

/** How many rows a page shows, chosen under the list and kept in `?so=N`. */
export const SIZE_PARAM = "so";
export const PAGE_SIZES = [5, 10, 20, 50] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** The rows a page asked for in the address, one of PAGE_SIZES; the list's own size (`fallback`) for anything else. */
export function parsePageSize(raw: string | string[] | undefined, fallback: PageSize): PageSize {
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return PAGE_SIZES.find((s) => s === value) ?? fallback;
}

/** `?so=` for a link: none for the list's own size, so its plain address stays plain. */
export function sizeParam(size: PageSize, fallback: PageSize): string | undefined {
  return size === fallback ? undefined : String(size);
}

/** How many pages `total` items fill, at least 1 so an empty list still has its one (empty) page. */
export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

/** The first and last row index (inclusive, 0-based) of a page, as Supabase's range() wants them. */
export function pageRange(page: number, size: number): [number, number] {
  const from = (page - 1) * size;
  return [from, from + size - 1];
}

export type Page<T> = { items: T[]; page: number; pages: number; total: number; size: number };

/** One page of a list already in memory; a page past the end shows the last one. */
export function pageOf<T>(all: readonly T[], page: number, size: number): Page<T> {
  const pages = pageCount(all.length, size);
  const shown = Math.min(page, pages);
  const [from] = pageRange(shown, size);
  return { items: all.slice(from, from + size), page: shown, pages, total: all.length, size };
}

/** The page numbers to offer: the first, the last, and two either side of the current one, with null for a gap. */
export function pageLinks(page: number, pages: number): (number | null)[] {
  const wanted = new Set([1, pages]);
  for (let p = page - 2; p <= page + 2; p++) if (p >= 1 && p <= pages) wanted.add(p);
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

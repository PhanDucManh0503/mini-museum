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

type Answer<T> = { data: T[] | null; count: number | null; error: { code?: string; message: string } | null };

/** PostgREST's answer (416) to a range that starts past the last row. */
const PAST_THE_END = "PGRST103";

/**
 * One page read from the database, with its exact count. A page past the end shows the last one, like pageOf(): an old
 * link, or the last item of the last page has just been decided. `read` asks for the rows from..to, afresh each time;
 * the answer carries the number of the page it holds.
 */
export async function readPageOf<T>(
  page: number,
  size: number,
  read: (from: number, to: number) => PromiseLike<Answer<T>>,
): Promise<Answer<T> & { page: number }> {
  const asked = await read(...pageRange(page, size));
  const past = asked.error ? asked.error.code === PAST_THE_END : asked.data?.length === 0;
  if (page === 1 || !past) return { ...asked, page };
  // A refused range comes without the count: the first page has it.
  const first = { ...(await read(...pageRange(1, size))), page: 1 };
  const last = pageCount(first.count ?? 0, size);
  if (first.error || last === 1) return first;
  const end = { ...(await read(...pageRange(last, size))), page: last };
  // Emptied meanwhile: the first page is there in any case.
  return end.error || end.data?.length === 0 ? first : end;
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

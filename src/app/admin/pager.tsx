import Link from "next/link";
import { LinkPending } from "@/components/link-pending";
import { PAGE_PARAM, PAGE_SIZES, pageLinks, SIZE_PARAM, sizeParam, type PageSize } from "@/lib/admin/paging";

const CELL =
  "inline-flex min-w-9 items-center justify-center gap-1 rounded-full border border-ink/15 px-3 py-1.5 tabular-nums transition hover:bg-wall-deep";
const CURRENT = `${CELL} border-accent font-semibold text-accent`;

/**
 * Under an admin list: which rows are on show, "Trước", the page numbers, "Sau", and how many rows a page (5, 10, 20,
 * 50; a new size starts again at page 1). Keeps the list's other filters (`query`) in every link. Nothing when the
 * list is no longer than the smallest page.
 */
export function Pager({
  base,
  query = {},
  page,
  pages,
  total,
  size,
  defaultSize,
  hash,
}: {
  base: string;
  query?: Record<string, string | undefined>;
  page: number;
  pages: number;
  total: number;
  size: PageSize;
  /** The list's own size, left out of its links. */
  defaultSize: PageSize;
  /** An anchor to land on, so a long page opens at its list. */
  hash?: string;
}) {
  if (total <= PAGE_SIZES[0]) return null;
  const href = (p: number, s: PageSize = size) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v) params.set(k, v);
    const so = sizeParam(s, defaultSize);
    if (so) params.set(SIZE_PARAM, so);
    if (p > 1) params.set(PAGE_PARAM, String(p));
    const qs = params.toString();
    return `${base}${qs ? `?${qs}` : ""}${hash ? `#${hash}` : ""}`;
  };
  const first = (page - 1) * size + 1;
  const last = Math.min(page * size, total);

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm">
      <nav aria-label="Trang" className="flex flex-wrap items-center gap-2">
        <span className="mr-2 text-ink-soft">
          {first}–{last} trên {total}
        </span>
        {page > 1 && (
          <Link href={href(page - 1)} className={CELL} rel="prev">
            ‹ Trước
            <LinkPending className="size-3" />
          </Link>
        )}
        {pages > 1 &&
          pageLinks(page, pages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} aria-hidden className="px-1 text-ink-soft">
                …
              </span>
            ) : p === page ? (
              <span key={p} aria-current="page" className={CURRENT}>
                {p}
              </span>
            ) : (
              <Link key={p} href={href(p)} className={CELL} aria-label={`Trang ${p}`}>
                {p}
              </Link>
            ),
          )}
        {page < pages && (
          <Link href={href(page + 1)} className={CELL} rel="next">
            Sau ›
            <LinkPending className="size-3" />
          </Link>
        )}
      </nav>
      <div role="group" aria-label="Số mục mỗi trang" className="flex items-center gap-1.5">
        <span className="mr-1 text-ink-soft">Mỗi trang</span>
        {PAGE_SIZES.map((s) =>
          s === size ? (
            <span key={s} aria-current="true" className={CURRENT}>
              {s}
            </span>
          ) : (
            <Link key={s} href={href(1, s)} className={CELL} aria-label={`${s} mục mỗi trang`}>
              {s}
            </Link>
          ),
        )}
      </div>
    </div>
  );
}

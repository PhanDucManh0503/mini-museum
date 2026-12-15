import Link from "next/link";
import { LinkPending } from "@/components/link-pending";
import { PAGE_PARAM, pageLinks } from "@/lib/admin/paging";

/**
 * Page links under an admin list: "Trước", the page numbers, "Sau", and which rows are on show. Keeps the list's other
 * filters (`query`) in every link. Nothing when the list fits on one page.
 */
export function Pager({
  base,
  query = {},
  page,
  pages,
  total,
  size,
  hash,
}: {
  base: string;
  query?: Record<string, string | undefined>;
  page: number;
  pages: number;
  total: number;
  size: number;
  /** An anchor to land on, so a long page opens at its list. */
  hash?: string;
}) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v) params.set(k, v);
    if (p > 1) params.set(PAGE_PARAM, String(p));
    const qs = params.toString();
    return `${base}${qs ? `?${qs}` : ""}${hash ? `#${hash}` : ""}`;
  };
  const first = (page - 1) * size + 1;
  const last = Math.min(page * size, total);
  const cell =
    "inline-flex min-w-9 items-center justify-center gap-1 rounded-full border border-ink/15 px-3 py-1.5 tabular-nums transition hover:bg-wall-deep";

  return (
    <nav aria-label="Trang" className="mt-6 flex flex-wrap items-center gap-2 text-sm">
      <span className="mr-2 text-ink-soft">
        {first}–{last} trên {total}
      </span>
      {page > 1 && (
        <Link href={href(page - 1)} className={cell} rel="prev">
          ‹ Trước
          <LinkPending className="size-3" />
        </Link>
      )}
      {pageLinks(page, pages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} aria-hidden className="px-1 text-ink-soft">
            …
          </span>
        ) : p === page ? (
          <span key={p} aria-current="page" className={`${cell} border-accent font-semibold text-accent`}>
            {p}
          </span>
        ) : (
          <Link key={p} href={href(p)} className={cell} aria-label={`Trang ${p}`}>
            {p}
          </Link>
        ),
      )}
      {page < pages && (
        <Link href={href(page + 1)} className={cell} rel="next">
          Sau ›
          <LinkPending className="size-3" />
        </Link>
      )}
    </nav>
  );
}

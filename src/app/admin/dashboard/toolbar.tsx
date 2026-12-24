import Link from "next/link";
import { Download } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import type { DashboardQuery } from "@/lib/admin/stats/views";
import { dashboardHref, DASHBOARD_VIEWS, statsFileHref } from "@/lib/admin/stats/views";

/**
 * The bar at the top of the admin home, kept in view while scrolling: which part of the report (tabs), then the
 * filters that part uses (period, section), and the Excel export. Every choice is a link, so a view can be shared.
 */
export function DashboardToolbar({
  query,
  periods,
  themes,
}: {
  query: DashboardQuery;
  periods: readonly number[];
  /** The sections to filter by, only on the parts that use them. */
  themes?: readonly { id: string; label: string }[];
}) {
  return (
    <div className="sticky top-0 z-20 -mx-4 mt-4 border-b border-ink/10 bg-wall/95 px-4 pt-2 pb-3 backdrop-blur sm:-mx-8 sm:px-8">
      <nav aria-label="Phần của báo cáo" className="-mx-1 flex gap-1 overflow-x-auto pb-2">
        {DASHBOARD_VIEWS.map((v) => (
          <Link
            key={v.id}
            href={dashboardHref({ ...query, view: v.id, theme: null })}
            scroll={false}
            aria-current={v.id === query.view ? "page" : undefined}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-ink-soft transition hover:bg-wall-deep hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:text-white"
          >
            {v.label}
            <LinkPending className="size-3" />
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
        <Chips
          label="Kỳ"
          items={periods.map((p) => ({ id: String(p), label: `${p} ngày` }))}
          current={String(query.period)}
          href={(id) => dashboardHref({ ...query, period: Number(id) })}
        />
        {themes && (
          <Chips
            label="Khu"
            items={[{ id: "", label: "Tất cả" }, ...themes]}
            current={query.theme ?? ""}
            href={(id) => dashboardHref({ ...query, theme: id || null })}
          />
        )}
        <a
          href={statsFileHref(query.period)}
          download
          className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1 font-semibold transition hover:bg-wall-deep"
        >
          <Download aria-hidden className="size-3.5" /> Excel
        </a>
      </div>
    </div>
  );
}

function Chips({
  label,
  items,
  current,
  href,
}: {
  label: string;
  items: { id: string; label: string }[];
  current: string;
  href: (id: string) => string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-1">
      <span className="mr-1 font-semibold text-ink-soft uppercase tracking-wide">{label}</span>
      {items.map((i) => (
        <Link
          key={i.id}
          href={href(i.id)}
          scroll={false}
          aria-current={i.id === current ? "true" : undefined}
          className="rounded-full border border-ink/15 px-2.5 py-0.5 font-semibold transition hover:bg-wall-deep aria-[current=true]:border-[#3D5AB8] aria-[current=true]:bg-[#3D5AB8] aria-[current=true]:text-white"
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

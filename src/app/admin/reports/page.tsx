import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { dayTime, int } from "@/lib/admin/format";
import { loadReportedWorks, type ReportedWorkEntry } from "@/lib/admin/reports/read";
import { ActionNotices } from "../action-notices";
import { ResolveForm } from "./resolve-form";
import { pageOf, parsePage, parsePageSize, type PageSize } from "@/lib/admin/paging";
import { Pager } from "../pager";

/** Reported works per page. */
const REPORTS_PAGE_SIZE: PageSize = 20;

export const metadata: Metadata = { title: "Báo cáo · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P3.8: what visitors reported (P2.8), one card per work: serious reasons first (a child's details, bullying,
 * unsuitable content), then the most reported. The admin looks at the work, hides it if needed, and marks the reports
 * handled. Reports say nothing about who sent them.
 */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ trang?: string | string[]; so?: string | string[] }>;
}) {
  await requireAdmin("/admin/reports");
  const [{ works: all, readable }, params] = await Promise.all([loadReportedWorks(), searchParams]);
  const size = parsePageSize(params.so, REPORTS_PAGE_SIZE);
  const works = pageOf(all, parsePage(params.trang), size);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Báo cáo</h1>

      <p className="mt-6 text-sm text-ink-soft">
        Người xem bấm &quot;Báo cáo&quot; dưới tranh và chọn một lý do có sẵn; không ghi ai gửi. Báo cáo về thông tin
        cá nhân, bắt nạt hay nội dung không phù hợp đứng trước. Xem tranh, ẩn nếu cần, rồi đánh dấu đã xử lý; người xem
        báo lại thì báo cáo mở lại.
      </p>

      <div className="mt-6">
        <ActionNotices>
          {!readable ? (
            <p role="alert" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
              Chưa đọc được báo cáo (cần chạy lại <code>supabase/schema.sql</code>).
            </p>
          ) : works.total === 0 ? (
            <p className="text-ink-soft">Không có báo cáo nào đang chờ.</p>
          ) : (
            <>
              <ol className="space-y-4">
                {works.items.map((w) => (
                  <ReportCard key={w.code} entry={w} />
                ))}
              </ol>
              <Pager base="/admin/reports" {...works} size={size} defaultSize={REPORTS_PAGE_SIZE} />
            </>
          )}
        </ActionNotices>
      </div>
    </div>
  );
}

const STATUS_TEXT: Record<ReportedWorkEntry["work"]["status"], string> = {
  approved: "Đang triển lãm",
  hidden: "Đang ẩn",
  removed: "Đã gỡ",
  other: "Không trưng bày",
  unknown: "Không tìm thấy tranh",
};

function ReportCard({ entry: w }: { entry: ReportedWorkEntry }) {
  const noRow = w.work.artworkId === null;
  return (
    <li className="grid gap-4 rounded-2xl border border-ink/10 bg-white/70 p-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <div>
        {w.work.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail of a public picture
          <img
            src={w.work.thumbUrl}
            alt={w.work.title ?? w.code}
            className="max-h-48 w-full rounded-lg border border-ink/10 bg-wall-deep object-contain"
          />
        ) : (
          <p className="rounded-lg bg-wall-deep p-4 text-xs text-ink-soft">Không có ảnh xem trước.</p>
        )}
      </div>
      <div className="min-w-0">
        <h2 className="font-display text-lg font-semibold">{w.work.title ?? "Tranh không còn trưng bày"}</h2>
        <p className="mt-1 text-xs">
          {w.serious && (
            <span className="mr-1 rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-800">Cần xem ngay</span>
          )}
          <span className="rounded-full bg-wall-deep px-2 py-0.5 font-semibold">{STATUS_TEXT[w.work.status]}</span>{" "}
          <span className="font-mono text-ink-soft">{w.code}</span>
        </p>
        <ul className="mt-2 space-y-0.5 text-sm">
          {w.reasons.map((r) => (
            <li key={r.reason}>
              {r.label} <span className="tabular-nums text-ink-soft">× {int(r.count)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
          {w.work.artist && (
            <>
              <dt className="text-ink-soft">Người vẽ</dt>
              <dd>{w.work.artist}</dd>
            </>
          )}
          <dt className="text-ink-soft">Báo cáo đầu</dt>
          <dd>{dayTime(w.firstAt)}</dd>
          {w.lastAt !== w.firstAt && (
            <>
              <dt className="text-ink-soft">Mới nhất</dt>
              <dd>{dayTime(w.lastAt)}</dd>
            </>
          )}
        </dl>
        <p className="mt-2 text-sm">
          {w.work.status === "approved" && (
            <Link href={`/artworks/${w.code}`} target="_blank" className="underline underline-offset-2">
              Xem trang tranh
            </Link>
          )}
          {!noRow && (
            <>
              {w.work.status === "approved" && " · "}
              <Link href={`/admin/artworks?q=${w.code}`} className="underline underline-offset-2">
                Mở ở trang Tranh
              </Link>
            </>
          )}
        </p>
        <ResolveForm
          key={w.lastAt}
          code={w.code}
          seen={w.lastAt}
          title={w.work.title ?? w.code}
          artworkId={w.work.artworkId}
          canHide={!noRow && w.work.status === "approved"}
        />
      </div>
    </li>
  );
}

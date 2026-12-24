import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import {
  loadWorks,
  parseWorkSearch,
  parseWorkView,
  REMOVAL_VIEW,
  WORK_VIEWS,
  WORKS_PAGE_SIZE,
  type AdminWork,
} from "@/lib/admin/works/read";
import { pageCount, parsePage, parsePageSize, sizeParam } from "@/lib/admin/paging";
import { Pager } from "../pager";
import { mediumLabel, type Medium } from "@/lib/artworks/mediums";
import { listMediums, listSections } from "@/lib/artworks/repository";
import { sectionLabel, type Section } from "@/lib/artworks/sections";
import { day } from "@/lib/admin/format";
import { ActionNotices } from "../action-notices";
import { WorkControls } from "./work-controls";

export const metadata: Metadata = { title: "Tranh · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P3.4: the works students posted. Find one by title or code, correct its details, hide it, show it again or remove
 * it; the works whose student asked to take them down (P2.7) have their own list. The works imported from Drive are
 * here too (DB.6).
 */
export default async function WorksPage({
  searchParams,
}: {
  searchParams: Promise<{
    trang_thai?: string | string[];
    q?: string | string[];
    trang?: string | string[];
    so?: string | string[];
  }>;
}) {
  await requireAdmin("/admin/artworks");
  const params = await searchParams;
  const view = parseWorkView(params.trang_thai);
  const search = parseWorkSearch(params.q);
  const size = parsePageSize(params.so, WORKS_PAGE_SIZE);
  // The rows a page the admin picked, kept when they search or change status.
  const so = sizeParam(size, WORKS_PAGE_SIZE);
  const [{ works, counts, total, page, byCode }, sections, mediums] = await Promise.all([
    loadWorks(view, search, parsePage(params.trang), size),
    listSections(),
    listMediums(),
  ]);
  const pages = pageCount(total, size);
  const removals = counts[REMOVAL_VIEW.id];
  const typed = typeof params.q === "string" ? params.q : "";
  const statusHref = (id: string) =>
    `/admin/artworks?trang_thai=${id}${typed ? `&q=${encodeURIComponent(typed)}` : ""}${so ? `&so=${so}` : ""}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Tranh</h1>

      <p className="mt-6 text-sm text-ink-soft">
        Tranh học sinh đăng và tranh nhập từ Google Drive. Tranh chờ duyệt thì duyệt ở trang{" "}
        <Link href="/admin/review" className="underline underline-offset-2">
          Duyệt tranh
        </Link>
        .
      </p>

      {removals > 0 && view !== REMOVAL_VIEW.id && (
        <p role="status" className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {removals} tranh học sinh xin gỡ.{" "}
          <Link href={`/admin/artworks?trang_thai=${REMOVAL_VIEW.id}`} className="font-semibold underline underline-offset-2">
            Xem và gỡ
          </Link>
        </p>
      )}

      <form action="/admin/artworks" className="mt-6 flex gap-2" role="search">
        <input type="hidden" name="trang_thai" value={view} />
        {so && <input type="hidden" name="so" value={so} />}
        <label htmlFor="q" className="sr-only">
          Tìm theo tên tranh hoặc mã 6 ký tự
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={typed}
          placeholder="Tên tranh hoặc mã 6 ký tự"
          className="min-w-0 flex-1 rounded-full border border-ink/20 bg-white px-4 py-2 text-sm"
        />
        <button type="submit" className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">
          Tìm
        </button>
      </form>

      {!byCode && (
        <nav aria-label="Lọc theo trạng thái" className="mt-4 flex flex-wrap gap-2 text-sm">
          {WORK_VIEWS.map((s) => (
            <Link
              key={s.id}
              href={statusHref(s.id)}
              aria-current={s.id === view ? "page" : undefined}
              className="rounded-full border border-ink/15 px-3 py-1 transition hover:bg-wall-deep aria-[current=page]:border-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent"
            >
              {s.label} <span className="tabular-nums">({counts[s.id]})</span>
            </Link>
          ))}
        </nav>
      )}

      {view === REMOVAL_VIEW.id && !byCode && (
        <p className="mt-4 text-sm text-ink-soft">
          Học sinh xin gỡ tranh đang trưng bày hoặc đang ẩn; xin sớm nhất đứng trước. Không cần lý do: quy định hứa gỡ
          bất cứ lúc nào. Tranh chưa từng trưng bày thì học sinh tự xoá, không vào đây. Học sinh huỷ yêu cầu thì tranh
          rời danh sách.
        </p>
      )}

      {/* Hiding, showing or removing often takes the work off this list: its confirmation stays above it. */}
      <div className="mt-6">
        <ActionNotices>
          {total === 0 ? (
            <p className="text-ink-soft">
              {search
                ? "Không tìm thấy tranh nào."
                : view === REMOVAL_VIEW.id
                  ? "Không có yêu cầu gỡ nào."
                  : "Không có tranh nào ở đây."}
            </p>
          ) : (
            <>
              <ul aria-label="Các tranh" className="space-y-4">
                {works.map((w) => (
                  <WorkCard key={w.id} work={w} sections={sections} mediums={mediums} />
                ))}
              </ul>
              <Pager
                base="/admin/artworks"
                query={{ trang_thai: view, q: typed || undefined }}
                page={page}
                pages={pages}
                total={total}
                size={size}
                defaultSize={WORKS_PAGE_SIZE}
              />
            </>
          )}
        </ActionNotices>
      </div>
    </div>
  );
}

const STATUS_LABEL = Object.fromEntries(WORK_VIEWS.map((s) => [s.id, s.label]));

function WorkCard({ work: w, sections, mediums }: { work: AdminWork; sections: Section[]; mediums: Medium[] }) {
  return (
    <li className="grid gap-4 rounded-2xl border border-ink/10 bg-white/70 p-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <div>
        {w.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail, often a 10-minute private link
          <img
            src={w.thumbUrl}
            alt={w.title}
            className="max-h-48 w-full rounded-lg border border-ink/10 bg-wall-deep object-contain"
          />
        ) : (
          <p className="rounded-lg bg-wall-deep p-4 text-xs text-ink-soft">Không có ảnh xem trước.</p>
        )}
      </div>
      <div className="min-w-0">
        <h2 className="font-display text-lg font-semibold">{w.title}</h2>
        <p className="mt-1 text-xs">
          <span className="rounded-full bg-wall-deep px-2 py-0.5 font-semibold">{STATUS_LABEL[w.status]}</span>{" "}
          <span className="font-mono text-ink-soft">{w.code}</span>
        </p>
        {w.removalRequestedAt && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-sm text-amber-900">
            Học sinh xin gỡ ngày {day(w.removalRequestedAt)}.
          </p>
        )}
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
          <dt className="text-ink-soft">Người vẽ</dt>
          <dd>{w.artist ? w.artist.displayName : w.artistName ? `${w.artistName} (nhập từ Drive)` : "Không rõ"}</dd>
          <dt className="text-ink-soft">Khu</dt>
          <dd>
            {sectionLabel(sections, w.theme)}
            {w.medium && ` · ${mediumLabel(mediums, w.medium)}`}
            {w.fandom && ` · ${w.fandom}`}
          </dd>
          {w.submittedAt && (
            <>
              <dt className="text-ink-soft">Gửi</dt>
              <dd>{day(w.submittedAt)}</dd>
            </>
          )}
          {w.reviewNote && (
            <>
              <dt className="text-ink-soft">Lời nhắn</dt>
              <dd>{w.reviewNote}</dd>
            </>
          )}
        </dl>
        {w.status === "approved" && (
          <p className="mt-2 text-sm">
            <Link href={`/artworks/${w.code}`} className="underline underline-offset-2">
              Xem trang tranh
            </Link>
          </p>
        )}
        <WorkControls work={w} sections={sections} mediums={mediums} />
      </div>
    </li>
  );
}

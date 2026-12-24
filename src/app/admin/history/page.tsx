import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { dayTime } from "@/lib/admin/format";
import { ACTION_GROUPS } from "@/lib/admin/history/labels";
import { HISTORY_PAGE_SIZE, loadHistory, parseHistoryQuery, type HistoryEntry } from "@/lib/admin/history/read";
import { pageCount, parsePage, parsePageSize, sizeParam } from "@/lib/admin/paging";
import { Pager } from "../pager";

export const metadata: Metadata = { title: "Lịch sử thao tác · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";

/**
 * P3.14: who did what and when, from audit_log: every decision on a work, every change to a work, an account or the
 * exhibition, and what students did to their own works. Read only; filtered by kind, by admin and by days.
 */
export default async function HistoryPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requireAdmin("/admin/history");
  const params = await searchParams;
  const query = parseHistoryQuery(params);
  const page = parsePage(params.trang as string | string[] | undefined);
  const size = parsePageSize(params.so as string | string[] | undefined, HISTORY_PAGE_SIZE);
  const history = await loadHistory(query, page, size);
  // The rows a page the admin picked, kept when they filter.
  const so = sizeParam(size, HISTORY_PAGE_SIZE);
  const filtered = Object.values(query).some((v) => v !== null);
  const kept = { nhom: query.group ?? undefined, nguoi: query.actor ?? undefined, tu: query.from ?? undefined,
    den: query.to ?? undefined };

  // Lines link to whoever did them, students too, who are not in the list of admins: keep that choice in the field.
  const picked = query.actor;
  const others = picked && history && !history.actors.some((a) => a.id === picked)
    ? [{ id: picked, name: history.entries.find((e) => e.actor?.id === picked)?.actor?.name ?? "Tài khoản đang lọc" }]
    : [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Lịch sử thao tác</h1>
      <p className="mt-6 text-sm text-ink-soft">
        Mọi thao tác trong khu quản trị (duyệt, sửa, ẩn, gỡ tranh; tài khoản; tour, thuyết minh, khu trưng bày) và việc
        học sinh tự làm với tranh của mình, mới nhất trước. Không sửa hay xoá được dòng nào ở đây.
      </p>

      {/* Keyed by the filters: following a link to other filters (an admin's name) keeps this page, and the fields
          would keep their old values, since defaultValue only applies when they are first drawn. */}
      <form
        key={JSON.stringify(query)}
        method="get"
        className="mt-6 grid gap-3 rounded-2xl border border-ink/10 p-4 sm:grid-cols-4"
      >
        {so && <input type="hidden" name="so" value={so} />}
        <label className="block text-sm">
          Loại việc
          <select name="nhom" defaultValue={query.group ?? ""} className={FIELD}>
            <option value="">Tất cả</option>
            {ACTION_GROUPS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Người làm
          <select name="nguoi" defaultValue={query.actor ?? ""} className={FIELD}>
            <option value="">Tất cả</option>
            {[...others, ...(history?.actors ?? [])].map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Từ ngày
          <input type="date" name="tu" defaultValue={query.from ?? ""} className={FIELD} />
        </label>
        <label className="block text-sm">
          Đến ngày
          <input type="date" name="den" defaultValue={query.to ?? ""} className={FIELD} />
        </label>
        <div className="flex items-center gap-3 sm:col-span-4">
          <button
            type="submit"
            className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90"
          >
            Lọc
          </button>
          {filtered && (
            <Link href={`/admin/history${so ? `?so=${so}` : ""}`} className="text-sm underline underline-offset-2">
              Bỏ lọc
            </Link>
          )}
        </div>
      </form>

      {!history ? (
        <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Chưa đọc được lịch sử. Tải lại trang sau ít phút.
        </p>
      ) : (
        <section aria-labelledby="history-list" className="mt-6">
          <h2 id="history-list" className="sr-only">
            Các thao tác
          </h2>
          <p className="text-sm text-ink-soft">
            {history.total === 0
              ? filtered
                ? "Không có thao tác nào khớp bộ lọc."
                : "Chưa có thao tác nào."
              : `${history.total} thao tác${filtered ? " khớp bộ lọc" : ""}.`}
          </p>
          {history.entries.length > 0 && (
            <ol aria-label="Thao tác, mới nhất trước" className="mt-3 divide-y divide-ink/10 border-y border-ink/10">
              {history.entries.map((e) => (
                <Line key={e.id} entry={e} />
              ))}
            </ol>
          )}
          <div className="mt-4">
            <Pager
              base="/admin/history"
              query={kept}
              page={page}
              pages={pageCount(history.total, size)}
              total={history.total}
              size={size}
              defaultSize={HISTORY_PAGE_SIZE}
            />
          </div>
        </section>
      )}
    </div>
  );
}

function Line({ entry: e }: { entry: HistoryEntry }) {
  return (
    <li className="py-3 text-sm">
      <p>
        <span className="font-semibold">{e.label}</span>
        {e.work && (
          <>
            {" · "}
            <Link href={`/admin/artworks?q=${e.work.code}`} className="underline underline-offset-2">
              {e.work.title}
            </Link>{" "}
            <code className="text-xs">{e.work.code}</code>
          </>
        )}
        {e.account && (
          <>
            {" · "}tài khoản {e.account.name}
            {e.account.code && <code className="ml-1 text-xs">{e.account.code}</code>}
          </>
        )}
      </p>
      {e.note && <p className="mt-1 whitespace-pre-line text-ink-soft">“{e.note}”</p>}
      <p className="mt-1 text-xs text-ink-soft">
        <time dateTime={e.at}>{dayTime(e.at)}</time>
        {" · "}
        {e.actor ? (
          <Link href={`/admin/history?nguoi=${e.actor.id}`} className="underline underline-offset-2">
            {e.actor.name}
          </Link>
        ) : e.action === "import" ? (
          "lệnh nhập tranh"
        ) : (
          "tài khoản đã xoá"
        )}
      </p>
    </li>
  );
}

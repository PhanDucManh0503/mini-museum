import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireAdmin } from "@/lib/admin/access";
import {
  countShown,
  everyDay,
  monthRows,
  readDbStats,
  STATS_DAYS,
  worksWithViews,
  type Count,
  type DbStats,
} from "@/lib/admin/stats";
import { WORK_STATUSES } from "@/lib/admin/works";
import { listArtworks } from "@/lib/artworks/repository";
import { artworkPath } from "@/lib/site";
import { serverSupabase } from "@/lib/supabase/server";
import { AdminNav } from "../admin-nav";

export const metadata: Metadata = { title: "Thống kê · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

const ACCOUNT_STATUSES = [
  { id: "active", label: "Đang hoạt động" },
  { id: "pending", label: "Chờ xác nhận" },
  { id: "locked", label: "Đang khoá" },
] as const;

const NUMBER = new Intl.NumberFormat("vi-VN");
const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const DAY = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "numeric", timeZone: "UTC" });

/**
 * P3.9: how the exhibition is doing. Views of each work's page (counted on the live site only, nothing kept about the
 * visitor), works on show by section and medium, works sent and approved per month, what the AI cost, and all of it
 * as an Excel file. Organisers' page, so Vietnamese only, like /labels.
 */
export default async function StatsPage() {
  await requireAdmin("/admin/stats");
  const [stats, works] = await Promise.all([serverSupabase().then(readDbStats), listArtworks()]);
  const { byTheme, byMedium } = countShown(works);
  const days = stats ? everyDay(stats.since, stats.today, stats.views_by_day) : [];
  const months = stats ? monthRows(stats) : [];
  const viewed = worksWithViews(works, stats?.views_by_code ?? []).filter((w) => w.recent > 0).slice(0, 10);
  const recentViews = days.reduce((sum, d) => sum + d.views, 0);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">Thống kê</h1>
      <AdminNav current="/admin/stats" />

      {!stats && (
        <p role="alert" className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          Chưa đọc được số liệu trong cơ sở dữ liệu (cần chạy lại <code>supabase/schema.sql</code>). Dưới đây chỉ có số
          tranh đang triển lãm.
        </p>
      )}

      <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Tranh đang triển lãm" value={NUMBER.format(works.length)} />
        <Stat label={`Lượt xem ${STATS_DAYS} ngày qua`} value={stats ? NUMBER.format(recentViews) : "–"} />
        <Stat label="Tranh gửi tháng này" value={months[0] ? NUMBER.format(months[0].sent) : "–"} />
        <Stat label="Chi phí AI tháng này" value={months[0] ? USD.format(months[0].aiCostUsd) : "–"} />
      </dl>
      <a
        href="/api/admin/stats-xlsx"
        download
        className="mt-4 inline-flex items-center gap-2 rounded-full border border-ink/15 px-4 py-1.5 text-sm font-semibold transition hover:bg-wall-deep"
      >
        <Download aria-hidden className="size-4" /> Tải file Excel
      </a>

      {stats && (
        <Section id="views" title={`Lượt xem ${STATS_DAYS} ngày qua`}>
          {recentViews === 0 ? (
            <p className="text-ink-soft">Chưa có lượt xem nào.</p>
          ) : (
            <DailyViews days={days} />
          )}
          <p className="mt-3 text-sm text-ink-soft">
            Mỗi lần trang của một bức tranh được mở (quét mã QR hoặc bấm vào tranh) là một lượt; cùng một tab mở lại
            không tính thêm. Chỉ đếm trên trang chính thức, không lưu gì về người xem.
          </p>
          {viewed.length > 0 && (
            <>
              <h3 className="mt-6 font-semibold">Xem nhiều nhất</h3>
              <Bars
                rows={viewed.map((w) => ({
                  id: w.code,
                  label: (
                    <Link href={artworkPath(w.code)} className="underline underline-offset-2">
                      {w.title}
                    </Link>
                  ),
                  sub: w.artist,
                  count: w.recent,
                }))}
              />
            </>
          )}
        </Section>
      )}

      <Section id="shown" title="Tranh đang triển lãm">
        <div className="grid gap-8 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">Theo khu</h3>
            <Bars rows={counts(byTheme)} />
          </div>
          <div>
            <h3 className="font-semibold">Theo chất liệu</h3>
            <Bars rows={counts(byMedium)} />
          </div>
        </div>
      </Section>

      {stats && (
        <>
          <Section id="months" title="Theo tháng">
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-ink/15 text-left text-ink-soft">
                    <th scope="col" className="py-2 pr-4 font-normal">
                      Tháng
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-normal">
                      Học sinh gửi
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-normal">
                      Được duyệt
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-normal">
                      Lần AI xem
                    </th>
                    <th scope="col" className="py-2 text-right font-normal">
                      Chi phí AI
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month} className="border-b border-ink/5">
                      <th scope="row" className="py-1.5 pr-4 text-left font-normal">
                        {m.month.slice(5)}/{m.month.slice(0, 4)}
                      </th>
                      <td className="py-1.5 pr-4 text-right">{NUMBER.format(m.sent)}</td>
                      <td className="py-1.5 pr-4 text-right">{NUMBER.format(m.approved)}</td>
                      <td className="py-1.5 pr-4 text-right">{NUMBER.format(m.aiChecks)}</td>
                      <td className="py-1.5 text-right">{USD.format(m.aiCostUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-ink-soft">
              Chỉ có tranh học sinh đăng; 37 tranh nhập từ Google Drive không có ngày gửi. Chi phí AI là lúc AI xem
              tranh trong hàng chờ duyệt.
            </p>
          </Section>

          <Section id="statuses" title="Tranh học sinh gửi và tài khoản">
            <div className="grid gap-8 sm:grid-cols-2">
              <div>
                <h3 className="font-semibold">Tranh, theo trạng thái</h3>
                <Bars rows={statusRows(WORK_STATUSES, stats.works_by_status)} />
              </div>
              <div>
                <h3 className="font-semibold">Tài khoản</h3>
                <Bars rows={statusRows(ACCOUNT_STATUSES, stats.accounts_by_status)} />
              </div>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="font-display text-xl font-semibold">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-ink/10 bg-white/60 p-4">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

type BarRow = { id: string; label: React.ReactNode; sub?: string; count: number };

const counts = (list: Count[]): BarRow[] => list.map((c) => ({ id: c.id || "none", label: c.label, count: c.count }));

function statusRows(statuses: readonly { id: string; label: string }[], counted: DbStats["works_by_status"]): BarRow[] {
  return statuses.map((s) => ({ id: s.id, label: s.label, count: counted[s.id] ?? 0 }));
}

/** One bar per row, longest = the largest count; the number is always written next to it. */
function Bars({ rows }: { rows: BarRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="mt-2 space-y-2 text-sm">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">
              {r.label}
              {r.sub && <span className="text-ink-soft"> · {r.sub}</span>}
            </span>
            <span className="tabular-nums">{NUMBER.format(r.count)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-ink/5">
            <div
              className="h-2 rounded-full bg-accent"
              style={{ width: `${(r.count / max) * 100}%`, minWidth: r.count > 0 ? "0.5rem" : 0 }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A column per day, oldest on the left. Hovering a column, or the table for screen readers, gives its number. */
function DailyViews({ days }: { days: { day: string; views: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.views));
  const label = (day: string) => DAY.format(new Date(`${day}T00:00:00Z`));
  return (
    <figure>
      <div aria-hidden className="flex h-36 items-end gap-0.5 border-b border-ink/15">
        {days.map((d) => (
          <div
            key={d.day}
            title={`${label(d.day)}: ${NUMBER.format(d.views)} lượt`}
            className="group flex h-full flex-1 items-end"
          >
            <div
              className="w-full rounded-t-sm bg-accent/80 transition group-hover:bg-accent"
              style={{ height: `${(d.views / max) * 100}%`, minHeight: d.views > 0 ? 2 : 0 }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1 flex justify-between text-xs text-ink-soft tabular-nums">
        <span>{label(days[0].day)}</span>
        <span>Nhiều nhất: {NUMBER.format(max)} lượt/ngày</span>
        <span>{label(days[days.length - 1].day)}</span>
      </div>
      <table className="sr-only">
        <caption>Lượt xem mỗi ngày</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <th scope="row">{label(d.day)}</th>
              <td>{d.views}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

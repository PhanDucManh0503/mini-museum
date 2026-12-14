import type { Metadata } from "next";
import { Download } from "lucide-react";
import { requireAdmin } from "@/lib/admin/access";
import { dayTime, int, pct, usd, waited } from "@/lib/admin/format";
import { aiSpentThisMonth, everyDay, monthRows, parsePeriod, PERIODS, periodViews, readDbStats } from "@/lib/admin/stats/read";
import { alerts, type RemovalRequests, type WaitingEdits } from "@/lib/admin/stats/alerts";
import type { OpenReports } from "@/lib/admin/reports/group";
import { countShown, DECISIONS, reviewBands, reviewTime, themeRows, worksWithViews } from "@/lib/admin/stats/report";
import { summaryFacts, summaryInput } from "@/lib/admin/stats/summary";
import {
  AI_BUDGET_USD,
  BUDGET_LEGEND,
  budgetTone,
  CHANGE_LEGEND,
  changeTone,
  MIN_BASE,
  WAIT_HOURS,
  WAIT_LEGEND,
  waitTone,
} from "@/lib/admin/stats/thresholds";
import { ACCOUNT_STATUSES } from "@/lib/admin/accounts/read";
import { readOpenReports } from "@/lib/admin/reports/read";
import { readRemovalRequests, WORK_STATUSES } from "@/lib/admin/works/read";
import { readWaitingEdits } from "@/lib/admin/edits/read";
import { themeLabel } from "@/lib/artworks/schema";
import { listArtworks } from "@/lib/artworks/repository";
import { artworkPath } from "@/lib/site";
import { aiProvider } from "@/lib/ai";
import { serverSupabase } from "@/lib/supabase/server";
import { AdminNav } from "../admin-nav";
import { ChartOrTable } from "../dashboard/chart-or-table";
import { DataTable } from "../dashboard/data-table";
import { AlertList, Bullet, DailyColumns, HBars, Kpi, Legend, PeriodPicker, Section } from "../dashboard/parts";
import { StatsSummary } from "../dashboard/summary";

export const metadata: Metadata = { title: "Thống kê · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P3.9: how the exhibition is doing, for the organisers. Laid out as the chart-selection playbook orders a report:
 * what needs doing, the overview (four numbers, each against a benchmark), the trend, the review flow, then the
 * detail per work. One period for the whole page, chosen at the top. Organisers' page, so Vietnamese only.
 */
export default async function StatsPage({ searchParams }: { searchParams: Promise<{ ky?: string | string[] }> }) {
  await requireAdmin("/admin/stats");
  const period = parsePeriod((await searchParams).ky);
  const supabase = await serverSupabase();
  const [stats, removals, reports, edits, works] = await Promise.all([
    readDbStats(supabase, period),
    readRemovalRequests(supabase),
    readOpenReports(supabase),
    readWaitingEdits(supabase),
    listArtworks(),
  ]);
  const shown = countShown(works);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">Thống kê</h1>
      <AdminNav current="/admin/stats" />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <PeriodPicker current={period} periods={PERIODS} />
        <a
          href="/api/admin/stats-xlsx"
          download
          className="inline-flex items-center gap-2 rounded-full border border-ink/15 px-3 py-1 text-xs font-semibold transition hover:bg-wall-deep"
        >
          <Download aria-hidden className="size-3.5" /> Tải file Excel
        </a>
      </div>
      {stats ? (
        <p className="mt-2 text-[11px] text-ink-soft">
          Từ {stats.since} đến {stats.today} (giờ Việt Nam) · số liệu lúc {dayTime(stats.now)} · so với {stats.days} ngày
          ngay trước đó.
        </p>
      ) : (
        <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          Chưa đọc được số liệu trong cơ sở dữ liệu (cần chạy lại <code>supabase/schema.sql</code>). Dưới đây chỉ có số
          tranh đang triển lãm.
        </p>
      )}

      {stats && <Dashboard stats={stats} removals={removals} reports={reports} edits={edits} works={works} />}

      <Section
        id="shown"
        title="Tranh đang triển lãm"
        lead={`${int(works.length)} tranh · theo khu và chất liệu · tính cả 37 tranh nhập từ Google Drive`}
      >
        <div className="grid gap-8 sm:grid-cols-2">
          {(
            [
              ["Theo khu", shown.byTheme],
              ["Theo chất liệu", shown.byMedium],
            ] as const
          ).map(([title, counts]) => (
            <div key={title}>
              <h3 className="mb-2 text-[13px] font-semibold">{title}</h3>
              <HBars
                rows={counts.map((c) => ({
                  id: c.id || "none",
                  label: c.label,
                  value: c.count,
                  tip: {
                    title: c.label,
                    rows: [
                      ["Tranh", int(c.count)],
                      ["Phần của triển lãm", pct(c.count / Math.max(1, works.length))],
                    ],
                  },
                }))}
              />
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function Dashboard({
  stats,
  removals,
  reports,
  edits,
  works,
}: {
  stats: NonNullable<Awaited<ReturnType<typeof readDbStats>>>;
  removals: RemovalRequests;
  reports: OpenReports | null;
  edits: WaitingEdits;
  works: Awaited<ReturnType<typeof listArtworks>>;
}) {
  const days = everyDay(stats.since, stats.today, stats.views_by_day);
  const { views, change: viewsChange } = periodViews(stats);
  const review = reviewTime(stats.review_hours);
  const spent = aiSpentThisMonth(stats);
  const sections = themeRows(works, stats);
  const viewed = worksWithViews(works, stats.views_by_code);
  const unseen = viewed.filter((w) => w.recent === 0).length;
  const decided = DECISIONS.reduce((s, d) => s + (stats.decisions[d.id] ?? 0), 0);
  const kyText = `${stats.days} ngày`;
  const facts = summaryFacts(stats, works);

  return (
    <>
      <Section
        id="summary"
        title="Tóm tắt"
        lead={`${kyText} qua, so với ${kyText} trước đó · những ý chính của trang này`}
        how={
          <>
            <p>
              Các ý chính do máy chủ tính từ đúng số liệu của các phần bên dưới. Khi có khoá AI, AI viết lại chúng thành
              một đoạn ngắn; đoạn nào có con số không nằm trong các ý thì bị bỏ, chỉ hiện các ý.
            </p>
            <p>
              Gửi cho AI chỉ có số liệu tổng, tên khu và tên tranh (đã công khai): không có ảnh, không có tên học sinh.
              Cùng một bộ số liệu thì dùng lại đoạn đã viết trong vài giờ, không gọi AI lại.
            </p>
          </>
        }
      >
        <StatsSummary facts={facts} input={summaryInput(stats, facts)} aiOn={aiProvider() !== null} />
      </Section>

      <Section id="todo" title="Việc cần làm" lead="Những gì đang chờ admin, việc trễ nhất trước">
        <AlertList alerts={alerts(stats, { removals, reports, edits })} />
      </Section>

      <Section
        id="overview"
        title="Tổng quan"
        lead={`${kyText} qua, so với ${kyText} trước đó`}
        how={
          <>
            <p>
              Lượt xem: số lần trang của một bức tranh được mở (quét mã QR hoặc bấm vào tranh), mỗi tab một lần mỗi tranh;
              chỉ đếm trên trang chính thức, không lưu gì về người xem. Bảng <code>artwork_views</code>.
            </p>
            <p>
              Thời gian chờ duyệt: từ lúc học sinh gửi tới quyết định của admin (duyệt, yêu cầu sửa, từ chối), trong kỳ.
              Trung vị: một nửa số tranh được trả lời nhanh hơn. P90: 9/10 tranh nhanh hơn. Bảng <code>audit_log</code>.
            </p>
            <p>
              Chi phí AI: tổng chi phí các lần AI xem tranh trong hàng chờ duyệt tháng này (bảng{" "}
              <code>artwork_checks</code>); ngân sách {AI_BUDGET_USD} USD/tháng lấy từ ước tính D6 trong PLAN.
            </p>
          </>
        }
      >
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi
            label={`Lượt xem ${kyText}`}
            value={int(views)}
            tone={changeTone(viewsChange)}
            compare={
              viewsChange === null
                ? `Kỳ trước ${int(stats.views_prev)}: chưa đủ ${MIN_BASE} để so`
                : `${viewsChange >= 0 ? "+" : "−"}${Math.abs(viewsChange).toFixed(1)}% so kỳ trước (${int(stats.views_prev)})`
            }
            spark={days.map((d) => d.views)}
          />
          <Kpi
            label={`Tranh được duyệt ${kyText}`}
            value={int(stats.period.approved)}
            compare={`Học sinh gửi ${int(stats.period.sent)} · kỳ trước duyệt ${int(stats.period.approved_prev)}`}
          />
          <Kpi
            label="Thời gian chờ duyệt"
            value={review.medianHours === null ? "—" : waited(review.medianHours)}
            tone={waitTone(review.medianHours)}
            compare={
              review.medianHours === null
                ? "Chưa có tranh nào được quyết định trong kỳ"
                : `Trung vị · P90 ${waited(review.p90Hours!)} · ${int(review.decided)} tranh`
            }
          />
          <Kpi
            label="Chi phí AI tháng này"
            value={usd(spent)}
            tone={budgetTone(spent)}
            compare={`${pct(spent / AI_BUDGET_USD)} ngân sách ${AI_BUDGET_USD} USD`}
          >
            <Bullet value={spent} target={AI_BUDGET_USD} tone={budgetTone(spent)} />
          </Kpi>
        </dl>
        <Legend title="Lượt xem so kỳ trước:" items={CHANGE_LEGEND} />
        <Legend title="Chờ duyệt:" items={WAIT_LEGEND} />
        <Legend title="Chi phí AI:" items={BUDGET_LEGEND} />
      </Section>

      <Section
        id="trend"
        title="Xu hướng lượt xem"
        lead={`Lượt mở trang tranh mỗi ngày · ${stats.since} → ${stats.today} · mọi tranh đang triển lãm`}
        how={
          <p>
            Vạch gạch: trung bình mỗi ngày của kỳ này; vạch chấm: của kỳ trước. Theo khu: lượt xem của các tranh đang
            triển lãm trong khu đó; &quot;Lượt/tranh&quot; chia cho số tranh của khu, để so các khu lớn nhỏ khác nhau.
          </p>
        }
      >
        {views === 0 ? (
          <p className="text-sm text-ink-soft">Chưa có lượt xem nào trong kỳ (chỉ đếm trên trang chính thức).</p>
        ) : (
          <ChartOrTable
            chart={<DailyColumns days={days} unit="lượt" previousAverage={stats.views_prev / stats.days} />}
            table={
              <DataTable
                caption="Lượt xem mỗi ngày"
                columns={[
                  { key: "day", label: "Ngày" },
                  { key: "views", label: "Lượt xem", kind: "number", bar: true },
                ]}
                rows={days.map((d) => ({ day: d.day, views: d.views }))}
              />
            }
          />
        )}

        <h3 className="mt-8 mb-2 text-[13px] font-semibold">Theo khu</h3>
        <DataTable
          caption="Lượt xem theo khu"
          columns={[
            { key: "khu", label: "Khu" },
            { key: "works", label: "Tranh", kind: "number" },
            { key: "views", label: "Lượt xem", kind: "number", bar: true },
            { key: "change", label: "So kỳ trước", kind: "change" },
            { key: "perWork", label: "Lượt/tranh", kind: "number", decimals: 1 },
            { key: "trend", label: "Xu hướng", kind: "spark" },
          ]}
          rows={sections.map((r) => ({
            khu: r.label,
            works: r.works,
            views: r.views,
            change: { change: r.change, tone: r.tone },
            perWork: r.perWork,
            trend: { spark: r.daily },
          }))}
        />
        <Legend title="So kỳ trước:" items={CHANGE_LEGEND} />
      </Section>

      <Section
        id="flow"
        title="Quy trình duyệt"
        lead={`Từ lúc học sinh gửi đến quyết định của admin · ${kyText} qua`}
        how={
          <p>
            Mỗi quyết định trong kỳ (bảng <code>audit_log</code>) tính một lần; tranh học sinh gửi lại sau khi sửa tính
            từ lần gửi mới. Tháng: theo ngày gửi và ngày duyệt, giờ Việt Nam; 37 tranh nhập từ Drive không có ngày gửi.
          </p>
        }
      >
        <div className="grid gap-8 sm:grid-cols-2">
          <div>
            <h3 className="text-[13px] font-semibold">Mất bao lâu</h3>
            <p className="mb-2 text-xs text-ink-soft">
              {review.onTime === null
                ? "Chưa có quyết định nào trong kỳ."
                : `${pct(review.onTime)} tranh được trả lời trong ${WAIT_HOURS.bad} giờ.`}
            </p>
            <HBars
              rows={reviewBands(stats.review_hours).map((b) => ({
                id: b.label,
                label: b.label,
                value: b.count,
                tone: b.tone,
                tip: {
                  title: b.label,
                  rows: [
                    ["Tranh", int(b.count)],
                    ["Phần của số đã quyết định", pct(b.count / Math.max(1, review.decided))],
                  ],
                },
              }))}
            />
            <Legend items={WAIT_LEGEND} />
          </div>
          <div>
            <h3 className="text-[13px] font-semibold">Kết quả</h3>
            <p className="mb-2 text-xs text-ink-soft">{int(decided)} quyết định trong kỳ.</p>
            <HBars
              rows={DECISIONS.map((d) => {
                const n = stats.decisions[d.id] ?? 0;
                return {
                  id: d.id,
                  label: d.label,
                  sub: decided ? pct(n / decided) : undefined,
                  value: n,
                  tip: {
                    title: d.label,
                    rows: [
                      ["Quyết định", int(n)],
                      ["Phần của tổng", decided ? pct(n / decided) : "—"],
                    ],
                  },
                };
              })}
            />
          </div>
        </div>

        <h3 className="mt-8 mb-2 text-[13px] font-semibold">Theo tháng</h3>
        <DataTable
          caption="Tranh gửi, được duyệt và chi phí AI theo tháng"
          columns={[
            { key: "month", label: "Tháng" },
            { key: "sent", label: "Học sinh gửi", kind: "number", bar: true },
            { key: "approved", label: "Được duyệt", kind: "number" },
            { key: "checks", label: "Lần AI xem", kind: "number" },
            { key: "cost", label: "Chi phí AI", kind: "usd" },
          ]}
          rows={monthRows(stats).map((m) => ({
            month: m.month,
            sent: m.sent,
            approved: m.approved,
            checks: m.aiChecks,
            cost: { usd: m.aiCostUsd },
          }))}
        />
      </Section>

      <Section
        id="works"
        title="Từng bức tranh"
        lead={`Lượt xem ${kyText} qua, so kỳ trước · ${int(unseen)}/${int(viewed.length)} tranh chưa có lượt xem nào trong kỳ`}
      >
        <DataTable
          caption="Lượt xem từng bức tranh"
          columns={[
            { key: "work", label: "Tranh" },
            { key: "khu", label: "Khu" },
            { key: "recent", label: "Lượt xem", kind: "number", bar: true },
            { key: "prev", label: "Kỳ trước", kind: "number" },
            { key: "change", label: "So kỳ trước", kind: "change" },
            { key: "total", label: "Từ đầu", kind: "number" },
          ]}
          rows={viewed.map((w) => ({
            work: { text: w.title, href: artworkPath(w.code), sub: w.artist },
            khu: themeLabel(w.theme),
            recent: w.recent,
            prev: w.prev,
            change: { change: w.change, tone: changeTone(w.change) },
            total: w.total,
          }))}
        />
        <Legend title="So kỳ trước:" items={CHANGE_LEGEND} />

        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          {(
            [
              ["Tranh học sinh gửi, theo trạng thái", WORK_STATUSES, stats.works_by_status, "Tranh"],
              ["Tài khoản", ACCOUNT_STATUSES, stats.accounts_by_status, "Tài khoản"],
            ] as const
          ).map(([title, statuses, counted, unit]) => (
            <div key={title}>
              <h3 className="mb-2 text-[13px] font-semibold">{title}</h3>
              <HBars
                rows={statuses.map((s) => ({
                  id: s.id,
                  label: s.label,
                  value: counted[s.id] ?? 0,
                  tip: { title: s.label, rows: [[unit, int(counted[s.id] ?? 0)]] },
                }))}
              />
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}

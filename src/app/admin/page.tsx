import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/access";
import { dayTime, int, pct, usd, waited } from "@/lib/admin/format";
import { aiSpentThisMonth, everyDay, monthRows, PERIODS, periodViews, readDbStats } from "@/lib/admin/stats/read";
import { parseDashboardQuery, type DashboardQuery } from "@/lib/admin/stats/views";
import { alerts, unreadLists, type RemovalRequests, type WaitingEdits } from "@/lib/admin/stats/alerts";
import type { OpenReports } from "@/lib/admin/reports/group";
import { countShown, DECISIONS, reviewBands, reviewTime, themeRows, worksWithViews } from "@/lib/admin/stats/report";
import { summaryFacts, summaryInput } from "@/lib/admin/stats/summary";
import {
  budgetLegend,
  budgetTone,
  budgetUse,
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
import type { Medium } from "@/lib/artworks/mediums";
import { getSiteSettings, listArtworks, listMediums, listSections } from "@/lib/artworks/repository";
import type { Section as ExhibitSection } from "@/lib/artworks/sections";
import { artworkPath } from "@/lib/site";
import { aiProvider } from "@/lib/ai";
import { serverSupabase } from "@/lib/supabase/server";
import { ChartOrTable } from "./dashboard/chart-or-table";
import { DataTable } from "./dashboard/data-table";
import { AlertList, Bullet, DailyColumns, HBars, Kpi, Legend, Section } from "./dashboard/parts";
import { StatsSummary } from "./dashboard/summary";
import { DashboardToolbar } from "./dashboard/toolbar";

export const metadata: Metadata = { title: "Tổng quan · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * The admin home and dashboard (P3.9, at /admin; /admin/stats redirects here): how the exhibition is doing, for the
 * organisers. One part at a time (`?xem=`), so nothing needs a long scroll: the overview (what needs doing, four
 * numbers against a benchmark, the summary), the views (trend, by section, each work; filter by section), the review
 * flow, and what is on show with the accounts. One period for every part, chosen in the bar at the top that stays in
 * view. Organisers' page, so Vietnamese only.
 */
export default async function AdminHome({
  searchParams,
}: {
  searchParams: Promise<{ xem?: string | string[]; ky?: string | string[]; khu?: string | string[] }>;
}) {
  await requireAdmin("/admin");
  const [sections, mediums, settings] = await Promise.all([listSections(), listMediums(), getSiteSettings()]);
  const query = parseDashboardQuery(await searchParams, sections.map((s) => s.id));
  const overview = query.view === "tong-quan";
  const supabase = await serverSupabase();
  // Only the overview lists what needs doing; the other parts skip those reads.
  const [stats, removals, reports, edits, works] = await Promise.all([
    readDbStats(supabase, query.period),
    overview ? readRemovalRequests(supabase) : null,
    overview ? readOpenReports(supabase) : null,
    overview ? readWaitingEdits(supabase) : null,
    listArtworks(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="font-display text-3xl font-bold">Tổng quan</h1>
        {stats && (
          <p className="text-[11px] text-ink-soft">
            {stats.since} → {stats.today} (giờ Việt Nam) · số liệu lúc {dayTime(stats.now)} · so với {stats.days} ngày
            ngay trước đó
          </p>
        )}
      </div>

      <DashboardToolbar query={query} periods={PERIODS} themes={query.view === "luot-xem" ? sections : undefined} />

      {!stats && (
        <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          Chưa đọc được số liệu trong cơ sở dữ liệu (cần chạy lại <code>supabase/schema.sql</code>). Dưới đây chỉ có số
          tranh đang triển lãm.
        </p>
      )}

      {stats && query.view === "tong-quan" && (
        <OverviewPart
          stats={stats}
          removals={removals}
          reports={reports}
          edits={edits ?? null}
          works={works}
          budget={settings.aiBudgetUsd}
        />
      )}
      {stats && query.view === "luot-xem" && (
        <ViewsPart stats={stats} works={works} query={query} sections={sections} />
      )}
      {stats && query.view === "duyet" && <ReviewPart stats={stats} />}
      {(query.view === "trien-lam" || !stats) && (
        <ShownPart stats={stats} works={works} sections={sections} mediums={mediums} />
      )}
    </div>
  );
}

type Stats = NonNullable<Awaited<ReturnType<typeof readDbStats>>>;
type Works = Awaited<ReturnType<typeof listArtworks>>;

function OverviewPart({
  stats,
  removals,
  reports,
  edits,
  works,
  budget,
}: {
  stats: Stats;
  removals: RemovalRequests;
  reports: OpenReports | null;
  edits: WaitingEdits;
  works: Works;
  budget: number;
}) {
  const days = everyDay(stats.since, stats.today, stats.views_by_day);
  const { views, change: viewsChange } = periodViews(stats);
  const review = reviewTime(stats.review_hours);
  const spent = aiSpentThisMonth(stats);
  const kyText = `${stats.days} ngày`;
  const other = { removals, reports, edits };
  const facts = summaryFacts(stats, works, budget, other);

  return (
    <>
      <Section
        id="numbers"
        title="Bốn con số chính"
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
              Chi phí AI: tổng chi phí mọi lần gọi AI tháng này (xem tranh, gợi ý cho học sinh, giọng đọc, tranh
              tương tự, tóm tắt, trợ lý; bảng <code>ai_spend</code>); ngân sách {budget} USD/tháng đặt ở trang Cài đặt.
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
            href="/admin?xem=luot-xem"
          />
          <Kpi
            label={`Tranh được duyệt ${kyText}`}
            value={int(stats.period.approved)}
            compare={`Học sinh gửi ${int(stats.period.sent)} · kỳ trước duyệt ${int(stats.period.approved_prev)}`}
            href="/admin?xem=duyet"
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
            href="/admin?xem=duyet"
          />
          <Kpi
            label="Chi phí AI tháng này"
            value={usd(spent)}
            tone={budgetTone(spent, budget)}
            compare={budgetUse(spent, budget)}
          >
            <Bullet value={spent} target={budget} tone={budgetTone(spent, budget)} />
          </Kpi>
        </dl>
        <details className="mt-2 text-[11px] text-ink-soft">
          <summary className="cursor-pointer select-none">Màu nghĩa là gì</summary>
          <Legend title="Lượt xem so kỳ trước:" items={CHANGE_LEGEND} />
          <Legend title="Chờ duyệt:" items={WAIT_LEGEND} />
          <Legend title="Chi phí AI:" items={budgetLegend(budget)} />
        </details>
      </Section>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section id="todo" title="Việc cần làm" lead="Những gì đang chờ admin, việc trễ nhất trước">
          <AlertList alerts={alerts(stats, budget, other)} unread={unreadLists(other)} />
        </Section>

        <Section
          id="summary"
          title="Tóm tắt"
          lead={`${kyText} qua, so với ${kyText} trước đó`}
          how={
            <>
              <p>
                Các ý chính do máy chủ tính từ đúng số liệu của báo cáo. Khi có khoá AI, AI viết lại chúng thành một đoạn
                ngắn; đoạn nào có con số không nằm trong các ý thì bị bỏ, chỉ hiện các ý.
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
      </div>
    </>
  );
}

function ViewsPart({
  stats,
  works,
  query,
  sections: list,
}: {
  stats: Stats;
  works: Works;
  query: DashboardQuery;
  sections: ExhibitSection[];
}) {
  const allDays = everyDay(stats.since, stats.today, stats.views_by_day);
  const sections = themeRows(works, stats, list);
  const picked = query.theme ? sections.find((r) => r.id === query.theme) : undefined;
  const days = picked ? allDays.map((d, i) => ({ ...d, views: picked.daily[i] ?? 0 })) : allDays;
  const total = days.reduce((sum, d) => sum + d.views, 0);
  const previous = picked ? picked.prev : stats.views_prev;
  const inScope = query.theme ? works.filter((w) => w.theme === query.theme) : works;
  const viewed = worksWithViews(inScope, stats.views_by_code);
  const unseen = viewed.filter((w) => w.recent === 0).length;
  const kyText = `${stats.days} ngày`;
  const scope = picked ? `khu ${picked.label}` : "mọi tranh đang triển lãm";

  return (
    <>
      <Section
        id="trend"
        title={picked ? `Lượt xem khu ${picked.label} mỗi ngày` : "Lượt xem mỗi ngày"}
        lead={`Lượt mở trang tranh · ${stats.since} → ${stats.today} · ${scope} · ${int(total)} lượt`}
        how={
          <p>
            Vạch gạch: trung bình mỗi ngày của kỳ này; vạch chấm: của kỳ trước. Chọn một khu ở thanh trên để chỉ xem tranh
            của khu đó.
          </p>
        }
      >
        {total === 0 ? (
          <p className="text-sm text-ink-soft">Chưa có lượt xem nào trong kỳ (chỉ đếm trên trang chính thức).</p>
        ) : (
          <ChartOrTable
            chart={<DailyColumns days={days} unit="lượt" previousAverage={previous / stats.days} />}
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
      </Section>

      <div className={picked ? "" : "grid gap-x-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"}>
        {!picked && (
          <Section
            id="by-theme"
            title="Theo khu"
            lead="Cột Lượt/tranh chia cho số tranh của khu, để so các khu lớn nhỏ khác nhau"
          >
            <DataTable
              caption="Lượt xem theo khu"
              columns={[
                { key: "khu", label: "Khu" },
                { key: "views", label: "Lượt xem", kind: "number" },
                { key: "change", label: "So kỳ trước", kind: "change" },
                { key: "perWork", label: "Lượt/tranh", kind: "number", decimals: 1 },
              ]}
              rows={sections.map((r) => ({
                khu: r.label,
                views: r.views,
                change: { change: r.change, tone: r.tone },
                perWork: r.perWork,
              }))}
            />
          </Section>
        )}

        <Section
          id="works"
          title="Từng bức tranh"
          lead={`${kyText} qua, so kỳ trước · ${int(unseen)}/${int(viewed.length)} tranh chưa có lượt xem nào trong kỳ`}
        >
          <DataTable
            caption="Lượt xem từng bức tranh"
            search={{ key: "work", placeholder: "Tìm tên tranh hoặc người vẽ" }}
            pageSize={10}
            columns={[
              { key: "work", label: "Tranh" },
              ...(picked ? [] : [{ key: "khu", label: "Khu" }]),
              { key: "recent", label: "Lượt xem", kind: "number", bar: true },
              { key: "change", label: "So kỳ trước", kind: "change" },
              { key: "total", label: "Từ đầu", kind: "number" },
            ]}
            rows={viewed.map((w) => ({
              work: { text: w.title, href: artworkPath(w.code), sub: w.artist },
              khu: w.section,
              recent: w.recent,
              change: { change: w.change, tone: changeTone(w.change) },
              total: w.total,
            }))}
          />
        </Section>
      </div>
      <Legend title="So kỳ trước:" items={CHANGE_LEGEND} />
    </>
  );
}

function ReviewPart({ stats }: { stats: Stats }) {
  const review = reviewTime(stats.review_hours);
  const decided = DECISIONS.reduce((s, d) => s + (stats.decisions[d.id] ?? 0), 0);
  const kyText = `${stats.days} ngày`;

  return (
    <>
      <Section
        id="flow"
        title="Quy trình duyệt"
        lead={`Từ lúc học sinh gửi đến quyết định của admin · ${kyText} qua`}
        how={
          <p>
            Mỗi quyết định trong kỳ (bảng <code>audit_log</code>) tính một lần; tranh gửi lại sau khi sửa thì lần
            duyệt sau tính từ lần gửi mới. Tháng: theo ngày gửi và ngày duyệt, giờ Việt Nam. Không tính tranh nhập từ
            Drive.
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
      </Section>

      <Section id="months" title="Theo tháng" lead="Tranh gửi, được duyệt và chi phí AI mỗi tháng">
        <DataTable
          caption="Tranh gửi, được duyệt và chi phí AI theo tháng"
          columns={[
            { key: "month", label: "Tháng" },
            { key: "sent", label: "Học sinh gửi", kind: "number", bar: true },
            { key: "approved", label: "Được duyệt", kind: "number" },
            { key: "checks", label: "Lần gọi AI", kind: "number" },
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
    </>
  );
}

function ShownPart({
  stats,
  works,
  sections,
  mediums,
}: {
  stats: Stats | null;
  works: Works;
  sections: ExhibitSection[];
  mediums: Medium[];
}) {
  const shown = countShown(works, sections, mediums);
  return (
    <>
      <Section
        id="shown"
        title="Tranh đang triển lãm"
        lead={`${int(works.length)} tranh · theo khu và chất liệu · tính cả tranh nhập từ Google Drive`}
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

      {stats && (
        <Section id="statuses" title="Tranh và tài khoản theo trạng thái" lead="Mọi tranh học sinh gửi, mọi tài khoản">
          <div className="grid gap-8 sm:grid-cols-2">
            {(
              [
                ["Tranh học sinh gửi", WORK_STATUSES, stats.works_by_status, "Tranh"],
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
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { dayTime, int, waited } from "@/lib/admin/format";
import { loadEditQueue, type EditDetails, type EditItem } from "@/lib/admin/edits/read";
import { loadQueue, type QueueItem } from "@/lib/admin/review/read";
import { readOpenReports } from "@/lib/admin/reports/read";
import { readRemovalRequests } from "@/lib/admin/works/read";
import { periodViews, readDbStats } from "@/lib/admin/stats/read";
import { alerts } from "@/lib/admin/stats/alerts";
import { reviewTime } from "@/lib/admin/stats/report";
import { CHANGE_LEGEND, changeTone, MIN_BASE, WAIT_LEGEND, waitTone } from "@/lib/admin/stats/thresholds";
import { aiProvider } from "@/lib/ai";
import { listArtworks } from "@/lib/artworks/repository";
import { mediumLabel, themeLabel } from "@/lib/artworks/schema";
import { serverSupabase } from "@/lib/supabase/server";
import { ActionNotices } from "./action-notices";
import { AdminNav } from "./admin-nav";
import { AiNoteBox } from "./ai-note";
import { QueueProcess } from "./queue-process";
import { AlertList, Kpi, Legend, Section, ToneIcon } from "./dashboard/parts";
import { EditReviewForm } from "./edit-review-form";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * The admin area's daily page (P3): what needs doing first, four numbers against their targets, then the review
 * queue (P3.3) with the AI's notes (P4.3) and how long each work has waited, then students' edits of works on show
 * beside the version on show (P2.11). Statistics are on /admin/stats (P3.9),
 * posted works on /admin/artworks (P3.4), reports on /admin/reports (P3.8), accounts on /admin/accounts (P3.5). Only for active admin accounts: anyone
 * else gets a 404 (src/lib/admin/access.ts), and the database refuses them again on every read and write. Organisers'
 * page, so Vietnamese only.
 */
export default async function AdminPage() {
  await requireAdmin("/admin");
  const supabase = await serverSupabase();
  const [stats, removals, reports, queue, edits, shown] = await Promise.all([
    readDbStats(supabase),
    readRemovalRequests(supabase),
    readOpenReports(supabase),
    loadQueue(),
    loadEditQueue(),
    listArtworks(),
  ]);
  const waitingEdits = { count: edits.length, oldest: edits[0]?.submittedAt ?? null };
  const aiOn = aiProvider() !== null;
  const now = stats?.now ?? new Date().toISOString();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">Quản trị</h1>
      <AdminNav current="/admin" />

      {stats ? (
        <>
          <Section id="todo" title="Việc cần làm" lead={`Việc trễ nhất trước · số liệu lúc ${dayTime(stats.now)}`}>
            <AlertList alerts={alerts(stats, { removals, reports, edits: waitingEdits })} />
          </Section>
          <Overview stats={stats} shown={shown.length} />
        </>
      ) : (
        <p role="alert" className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          Chưa đọc được số liệu tổng quan (cần chạy lại <code>supabase/schema.sql</code>). Hàng chờ duyệt vẫn dùng được.
        </p>
      )}

      <Section
        id="queue"
        title={`Chờ duyệt${queue.length > 0 ? ` (${queue.length})` : ""}`}
        lead="Tranh gửi trước đứng trước. Báo cáo của người xem ở trang Báo cáo."
      >
        <ActionNotices>
          {queue.length === 0 ? (
            <p className="text-ink-soft">Không có tranh nào đang chờ duyệt.</p>
          ) : (
            <>
              <Legend title="Đã chờ:" items={WAIT_LEGEND} />
              <ol className="mt-4 space-y-6">
                {queue.map((item) => (
                  <QueueCard key={item.id} item={item} aiOn={aiOn} now={now} />
                ))}
              </ol>
            </>
          )}
        </ActionNotices>
      </Section>

      <Section
        id="edits"
        title={`Bản sửa tranh đang trưng bày${edits.length > 0 ? ` (${edits.length})` : ""}`}
        lead="Học sinh sửa tranh đã duyệt. Triển lãm vẫn hiện bản cũ tới khi duyệt bản sửa."
      >
        <ActionNotices>
          {edits.length === 0 ? (
            <p className="text-ink-soft">Không có bản sửa nào đang chờ.</p>
          ) : (
            <ol className="mt-4 space-y-6">
              {edits.map((item) => (
                <EditCard key={item.artworkId} item={item} aiOn={aiOn} now={now} />
              ))}
            </ol>
          )}
        </ActionNotices>
      </Section>
    </div>
  );
}

/** Four numbers, each against its benchmark; the rest is on /admin/stats. */
function Overview({ stats, shown }: { stats: NonNullable<Awaited<ReturnType<typeof readDbStats>>>; shown: number }) {
  const waiting = stats.waiting.works;
  const oldest = waiting.oldest ? (new Date(stats.now).getTime() - new Date(waiting.oldest).getTime()) / 3_600_000 : null;
  const review = reviewTime(stats.review_hours);
  const { views, change } = periodViews(stats);
  return (
    <Section id="overview" title="Tổng quan" lead={`${stats.days} ngày qua · chi tiết ở trang Thống kê`}>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Tranh chờ duyệt"
          value={int(waiting.count)}
          tone={waiting.count ? waitTone(oldest) : "good"}
          compare={oldest === null ? "Hàng chờ trống" : `Chờ lâu nhất ${waited(oldest)}`}
        />
        <Kpi
          label="Thời gian chờ duyệt"
          value={review.medianHours === null ? "—" : waited(review.medianHours)}
          tone={waitTone(review.medianHours)}
          compare={review.medianHours === null ? "Chưa có quyết định trong kỳ" : `Trung vị của ${int(review.decided)} tranh`}
        />
        <Kpi
          label="Đang triển lãm"
          value={int(shown)}
          compare={`+${int(stats.period.approved)} tranh duyệt trong ${stats.days} ngày`}
        />
        <Kpi
          label={`Lượt xem ${stats.days} ngày`}
          value={int(views)}
          tone={changeTone(change)}
          compare={
            change === null
              ? `Kỳ trước dưới ${MIN_BASE}: chưa so được`
              : `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(1)}% so kỳ trước`
          }
        />
      </dl>
      <Legend title="Chờ duyệt:" items={WAIT_LEGEND} />
      <Legend title="Lượt xem so kỳ trước:" items={CHANGE_LEGEND} />
      <p className="mt-2 text-xs text-ink-soft">
        <Link href="/admin/stats" className="underline underline-offset-2">
          Xem thống kê đầy đủ
        </Link>{" "}
        · tài khoản, đổi tên và giới thiệu ở trang{" "}
        <Link href="/admin/accounts" className="underline underline-offset-2">
          Tài khoản
        </Link>
        .
      </p>
    </Section>
  );
}

function QueueCard({ item, aiOn, now }: { item: QueueItem; aiOn: boolean; now: string }) {
  const hours = (new Date(now).getTime() - new Date(item.submittedAt).getTime()) / 3_600_000;
  return (
    <li className="grid gap-5 rounded-2xl border border-ink/10 bg-white/70 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        {item.imageUrl ? (
          <a href={item.imageUrl} target="_blank" rel="noreferrer" title="Mở ảnh gốc (link dùng được 10 phút)">
            {/* eslint-disable-next-line @next/next/no-img-element -- a private original behind a 10-minute link, not for next/image */}
            <img
              src={item.imageUrl}
              alt={item.title}
              width={item.width ?? undefined}
              height={item.height ?? undefined}
              className="h-auto max-h-[28rem] w-full rounded-lg border border-ink/10 bg-wall-deep object-contain"
            />
          </a>
        ) : (
          <p className="rounded-lg bg-wall-deep p-6 text-sm text-ink-soft">Chưa mở được ảnh, tải lại trang để thử lại.</p>
        )}
        <QueueProcess
          steps={item.processUrls}
          picture={item.imageUrl}
          width={item.width}
          height={item.height}
          title={item.title}
        />
      </div>
      <div>
        <h3 className="font-display text-lg font-semibold">{item.title}</h3>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-ink-soft">Người vẽ</dt>
          <dd>
            {item.artist ? (
              <Link href={`/artists/${item.artist.publicCode}`} className="underline underline-offset-2">
                {item.artist.displayName}
              </Link>
            ) : (
              "Không rõ"
            )}
          </dd>
          <dt className="text-ink-soft">Khu</dt>
          <dd>{themeLabel(item.theme)}</dd>
          {item.medium && (
            <>
              <dt className="text-ink-soft">Chất liệu</dt>
              <dd>{mediumLabel(item.medium)}</dd>
            </>
          )}
          {item.fandom && (
            <>
              <dt className="text-ink-soft">Nhân vật từ</dt>
              <dd>{item.fandom}</dd>
            </>
          )}
          <dt className="text-ink-soft">Gửi lúc</dt>
          <dd className="flex flex-wrap items-center gap-x-2">
            {dayTime(item.submittedAt)}
            <span className="inline-flex items-center gap-1 text-ink-soft">
              <ToneIcon tone={waitTone(hours)} className="size-3.5" />
              đã chờ {waited(hours)}
            </span>
          </dd>
          {item.width && item.height && (
            <>
              <dt className="text-ink-soft">Ảnh gốc</dt>
              <dd className="tabular-nums">
                {item.width} × {item.height} px
              </dd>
            </>
          )}
        </dl>
        {item.description && <p className="mt-3 whitespace-pre-line text-sm">{item.description}</p>}
        {item.voiceUrl && (
          <div className="mt-3">
            <p className="text-sm font-semibold">Lời giới thiệu em tự thu âm</p>
            <p className="text-xs text-ink-soft">
              Duyệt thì người xem nghe được ở trang tranh và trong phòng 3D: nghe hết trước khi duyệt.
            </p>
            {/* A private file behind a 10-minute link, loaded only when the admin presses play. */}
            <audio controls preload="none" src={item.voiceUrl} className="mt-1 w-full">
              Trình duyệt không phát được âm thanh.
            </audio>
          </div>
        )}
        <AiNoteBox artworkId={item.id} kept={item.aiNote} canAsk={aiOn} chosenTheme={item.theme} />
        <ReviewForm artworkId={item.id} title={item.title} />
      </div>
    </li>
  );
}

/** The details an edit changes, each before and after; theme and medium by their labels. */
function changes(before: EditDetails, after: EditDetails): { label: string; before: string; after: string }[] {
  const shown = (d: EditDetails) => ({
    "Tên tranh": d.title,
    Khu: themeLabel(d.theme),
    "Chất liệu": d.medium ? mediumLabel(d.medium) : "",
    "Nhân vật từ": d.fandom ?? "",
    "Giới thiệu": d.description ?? "",
  });
  const b = shown(before);
  const a = shown(after);
  return (Object.keys(b) as (keyof typeof b)[])
    .filter((k) => b[k] !== a[k])
    .map((k) => ({ label: k, before: b[k] || "(trống)", after: a[k] || "(trống)" }));
}

function EditCard({ item, aiOn, now }: { item: EditItem; aiOn: boolean; now: string }) {
  const hours = (new Date(now).getTime() - new Date(item.submittedAt).getTime()) / 3_600_000;
  const changed = changes(item.current, item.proposed);
  const picture = (label: string, url: string | null, width: number | null, height: number | null, alt: string) => (
    <figure>
      <figcaption className="mb-1 text-xs font-semibold text-ink-soft">{label}</figcaption>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" title="Mở ảnh">
          {/* eslint-disable-next-line @next/next/no-img-element -- an admin's look at one picture, not for next/image */}
          <img
            src={url}
            alt={alt}
            width={width ?? undefined}
            height={height ?? undefined}
            className="h-auto max-h-64 w-full rounded-lg border border-ink/10 bg-wall-deep object-contain"
          />
        </a>
      ) : (
        <p className="rounded-lg bg-wall-deep p-4 text-sm text-ink-soft">Chưa mở được ảnh, tải lại trang để thử lại.</p>
      )}
    </figure>
  );
  return (
    <li className="grid gap-5 rounded-2xl border border-ink/10 bg-white/70 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        {picture(
          item.newPicture ? "Đang trưng bày" : "Ảnh giữ nguyên",
          item.current.imageUrl,
          item.current.width,
          item.current.height,
          item.current.title,
        )}
        {item.newPicture &&
          picture(
            "Ảnh mới (link dùng được 10 phút)",
            item.newPicture.url,
            item.newPicture.width,
            item.newPicture.height,
            item.proposed.title,
          )}
        {/* The AI looks at a new picture as at a work waiting for review (P4.3); an edit without one has nothing new. */}
        {item.newPicture && (
          <AiNoteBox artworkId={item.artworkId} kept={item.aiNote} canAsk={aiOn} chosenTheme={item.proposed.theme} />
        )}
      </div>
      <div>
        <h3 className="font-display text-lg font-semibold">{item.proposed.title}</h3>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-ink-soft">Người vẽ</dt>
          <dd>
            {item.artist ? (
              <Link href={`/artists/${item.artist.publicCode}`} className="underline underline-offset-2">
                {item.artist.displayName}
              </Link>
            ) : (
              "Không rõ"
            )}
          </dd>
          <dt className="text-ink-soft">Trang tranh</dt>
          <dd>
            <Link href={`/artworks/${item.code}`} className="font-mono underline underline-offset-2">
              {item.code}
            </Link>
          </dd>
          <dt className="text-ink-soft">Gửi lúc</dt>
          <dd className="flex flex-wrap items-center gap-x-2">
            {dayTime(item.submittedAt)}
            <span className="inline-flex items-center gap-1 text-ink-soft">
              <ToneIcon tone={waitTone(hours)} className="size-3.5" />
              đã chờ {waited(hours)}
            </span>
          </dd>
        </dl>
        {changed.length > 0 ? (
          <table className="mt-3 w-full text-left text-sm">
            <caption className="sr-only">Thông tin thay đổi</caption>
            <thead className="text-ink-soft">
              <tr>
                <th scope="col" className="py-1 pr-2 font-normal">
                  Mục
                </th>
                <th scope="col" className="py-1 pr-2 font-normal">
                  Trước
                </th>
                <th scope="col" className="py-1 font-normal">
                  Sau
                </th>
              </tr>
            </thead>
            <tbody>
              {changed.map((c) => (
                <tr key={c.label} className="border-t border-ink/10 align-top">
                  <th scope="row" className="py-1 pr-2 font-semibold">
                    {c.label}
                  </th>
                  <td className="whitespace-pre-line py-1 pr-2 text-ink-soft">{c.before}</td>
                  <td className="whitespace-pre-line py-1">{c.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-3 text-sm text-ink-soft">
            {item.newPicture ? "Chỉ đổi ảnh, thông tin giữ nguyên." : "Không khác bản đang trưng bày."}
          </p>
        )}
        <EditReviewForm artworkId={item.artworkId} submittedAt={item.submittedAt} title={item.proposed.title} />
      </div>
    </li>
  );
}

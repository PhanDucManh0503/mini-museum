import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { aiProvider } from "@/lib/ai";
import { loadOverview, loadQueue, type QueueItem } from "@/lib/admin/queue";
import { listArtworks } from "@/lib/artworks/repository";
import { mediumLabel, themeLabel } from "@/lib/artworks/schema";
import { AdminNav } from "./admin-nav";
import { AiNoteBox } from "./ai-note";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * The admin area (P3): the overview (P3.2) and the review queue (P3.3) with the AI's notes (P4.3); posted works are
 * managed on /admin/artworks (P3.4), accounts on /admin/accounts (P3.5). Only for active admin accounts: anyone else
 * gets a 404 (src/lib/admin/access.ts), and the database refuses them again on every read and write. Organisers'
 * page, so Vietnamese only, like /labels.
 */
export default async function AdminPage() {
  await requireAdmin("/admin");
  const [overview, queue, shown] = await Promise.all([loadOverview(), loadQueue(), listArtworks()]);
  const aiOn = aiProvider() !== null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">Quản trị</h1>
      <AdminNav current="/admin" />

      <section aria-labelledby="overview" className="mt-8">
        <h2 id="overview" className="font-display text-xl font-semibold">
          Tổng quan
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Tranh chờ duyệt" value={overview?.worksWaiting} />
          <Stat label="Đang triển lãm" value={shown.length} />
          <Stat label="Tài khoản" value={overview?.accounts} />
          <Stat label="Tài khoản chờ xác nhận" value={overview?.accountsWaiting} />
        </dl>
        <p className="mt-3 text-sm text-ink-soft">
          {overview && overview.worksChangesRequested > 0 && (
            <>{overview.worksChangesRequested} tranh đang chờ học sinh sửa. </>
          )}
          Xác nhận, khoá tài khoản và duyệt đổi tên, giới thiệu ở trang{" "}
          <Link href="/admin/accounts" className="underline underline-offset-2">
            Tài khoản
          </Link>
          . Báo cáo nội dung: chưa có (P2.8).
        </p>
      </section>

      <section aria-labelledby="queue" className="mt-12">
        <h2 id="queue" className="font-display text-xl font-semibold">
          Chờ duyệt{queue.length > 0 && ` (${queue.length})`}
        </h2>
        {queue.length === 0 ? (
          <p className="mt-3 text-ink-soft">Không có tranh nào đang chờ duyệt.</p>
        ) : (
          <ol className="mt-4 space-y-6">
            {queue.map((item) => (
              <QueueCard key={item.id} item={item} aiOn={aiOn} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="rounded-xl border border-ink/10 bg-white/60 p-4">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{value ?? "–"}</dd>
    </div>
  );
}

const SUBMITTED = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

function QueueCard({ item, aiOn }: { item: QueueItem; aiOn: boolean }) {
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
          <dd>{SUBMITTED.format(new Date(item.submittedAt))}</dd>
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
        <AiNoteBox artworkId={item.id} kept={item.aiNote} canAsk={aiOn} chosenTheme={item.theme} />
        <ReviewForm artworkId={item.id} title={item.title} />
      </div>
    </li>
  );
}

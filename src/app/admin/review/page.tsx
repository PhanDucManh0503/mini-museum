import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin/access";
import { dayTime, waited } from "@/lib/admin/format";
import { loadEditQueue, type EditDetails, type EditItem } from "@/lib/admin/edits/read";
import { loadQueue, QUEUE_PAGE_SIZE, type QueueItem } from "@/lib/admin/review/read";
import { pageCount, parsePage, parsePageSize } from "@/lib/admin/paging";
import { Pager } from "../pager";
import { WAIT_LEGEND, waitTone } from "@/lib/admin/stats/thresholds";
import { aiProvider } from "@/lib/ai";
import { mediumLabel, type Medium } from "@/lib/artworks/mediums";
import { listMediums, listSections } from "@/lib/artworks/repository";
import { sectionLabel, type Section as ExhibitSection } from "@/lib/artworks/sections";
import { ActionNotices } from "../action-notices";
import { AiNoteBox } from "../ai-note";
import { QueueProcess } from "../queue-process";
import { Legend, Section, ToneIcon } from "../dashboard/parts";
import { EditReviewForm } from "../edit-review-form";
import { ReviewForm } from "../review-form";
import { VoicePlayer } from "../voice-player";

export const metadata: Metadata = { title: "Duyệt tranh · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * The review desk (P3.3): works waiting for review, oldest first, with the AI's notes (P4.3) and how long each has
 * waited, then students' edits of works on show beside the version on show (P2.11). The admin home (/admin) counts
 * them and links here. Only for active admin accounts (src/proxy.ts and src/lib/admin/access.ts); organisers' page,
 * so Vietnamese only.
 */
export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ trang?: string | string[]; so?: string | string[] }>;
}) {
  await requireAdmin("/admin/review");
  const params = await searchParams;
  const size = parsePageSize(params.so, QUEUE_PAGE_SIZE);
  const [{ items: queue, total, page }, edits, sections, mediums] = await Promise.all([
    loadQueue(parsePage(params.trang), size),
    loadEditQueue(),
    listSections(),
    listMediums(),
  ]);
  const aiOn = aiProvider() !== null;
  // How long each work has waited is counted from this request's time, never from a prerendered one.
  await connection();
  const now = new Date().toISOString();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Duyệt tranh</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Tranh học sinh gửi và bản sửa của tranh đang trưng bày. Chưa duyệt thì người xem không thấy.
      </p>

      <Section
        id="queue"
        title={`Chờ duyệt${total > 0 ? ` (${total})` : ""}`}
        lead="Tranh gửi trước đứng trước. Báo cáo của người xem ở trang Báo cáo."
      >
        <ActionNotices>
          {total === 0 ? (
            <p className="text-ink-soft">Không có tranh nào đang chờ duyệt.</p>
          ) : (
            <>
              <Legend title="Đã chờ:" items={WAIT_LEGEND} />
              <ol className="mt-4 space-y-6">
                {queue.map((item) => (
                  <QueueCard key={item.id} item={item} aiOn={aiOn} now={now} sections={sections} mediums={mediums} />
                ))}
              </ol>
              <Pager
                base="/admin/review"
                hash="queue"
                page={page}
                pages={pageCount(total, size)}
                total={total}
                size={size}
                defaultSize={QUEUE_PAGE_SIZE}
              />
            </>
          )}
        </ActionNotices>
      </Section>

      <Section
        id="edits"
        title={`Bản sửa tranh đang trưng bày${edits?.length ? ` (${edits.length})` : ""}`}
        lead="Học sinh sửa tranh đã duyệt. Triển lãm vẫn hiện bản cũ tới khi duyệt bản sửa."
      >
        <ActionNotices>
          {!edits ? (
            <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Chưa đọc được danh sách bản sửa. Tải lại trang để thử lại.
            </p>
          ) : edits.length === 0 ? (
            <p className="text-ink-soft">Không có bản sửa nào đang chờ.</p>
          ) : (
            <ol className="mt-4 space-y-6">
              {edits.map((item) => (
                <EditCard
                  key={item.artworkId}
                  item={item}
                  aiOn={aiOn}
                  now={now}
                  sections={sections}
                  mediums={mediums}
                />
              ))}
            </ol>
          )}
        </ActionNotices>
      </Section>
    </div>
  );
}

type CardProps = { aiOn: boolean; now: string; sections: ExhibitSection[]; mediums: Medium[] };

function QueueCard({ item, aiOn, now, sections, mediums }: CardProps & { item: QueueItem }) {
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
          <dd>{sectionLabel(sections, item.theme)}</dd>
          {item.medium && (
            <>
              <dt className="text-ink-soft">Chất liệu</dt>
              <dd>{mediumLabel(mediums, item.medium)}</dd>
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
            <VoicePlayer src={item.voiceUrl} />
          </div>
        )}
        <AiNoteBox
          artworkId={item.id}
          kept={item.aiNote}
          canAsk={aiOn}
          chosenTheme={item.theme}
          sections={sections}
          mediums={mediums}
        />
        {item.ownerLocked && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Tài khoản của học sinh đang khoá: duyệt bây giờ thì tranh chưa hiện, mở khoá mới lên triển lãm.
          </p>
        )}
        <ReviewForm artworkId={item.id} seen={item.seen} title={item.title} />
      </div>
    </li>
  );
}

/** The details an edit changes, each before and after; theme and medium by their labels. */
function changes(
  before: EditDetails,
  after: EditDetails,
  sections: ExhibitSection[],
  mediums: Medium[],
): { label: string; before: string; after: string }[] {
  const shown = (d: EditDetails) => ({
    "Tên tranh": d.title,
    Khu: sectionLabel(sections, d.theme),
    "Chất liệu": d.medium ? mediumLabel(mediums, d.medium) : "",
    "Nhân vật từ": d.fandom ?? "",
    "Giới thiệu": d.description ?? "",
  });
  const b = shown(before);
  const a = shown(after);
  return (Object.keys(b) as (keyof typeof b)[])
    .filter((k) => b[k] !== a[k])
    .map((k) => ({ label: k, before: b[k] || "(trống)", after: a[k] || "(trống)" }));
}

function EditCard({ item, aiOn, now, sections, mediums }: CardProps & { item: EditItem }) {
  const hours = (new Date(now).getTime() - new Date(item.submittedAt).getTime()) / 3_600_000;
  const changed = changes(item.current, item.proposed, sections, mediums);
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
          <AiNoteBox
            artworkId={item.artworkId}
            kept={item.aiNote}
            canAsk={aiOn}
            chosenTheme={item.proposed.theme}
            sections={sections}
            mediums={mediums}
          />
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

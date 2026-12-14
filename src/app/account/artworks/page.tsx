import type { Metadata } from "next";
import Link from "next/link";
import { canEdit } from "@/lib/artworks/editing";
import { OWNER_STATUS } from "@/lib/artworks/owner-status";
import { removalKind } from "@/lib/artworks/removal";
import { listMyArtworks } from "@/lib/artworks/repository";
import { themeLabel } from "@/lib/artworks/schema";
import { requireProfile } from "@/lib/auth/session";
import { RemovalControls } from "./removal-controls";

export const metadata: Metadata = { title: "Tác phẩm của tôi", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

/** Badge colours; the pairs reuse the avatar colours of src/lib/profile/fields.ts, all at 4.5:1 or more. */
const TONE = {
  wait: "bg-wall-deep text-ink",
  ok: "bg-[#dcefdc] text-[#2f6b33]",
  act: "bg-[#f8edc4] text-[#6e5208]",
  off: "bg-danger-soft text-danger",
} as const;

const DATE = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

/**
 * P2.5: a student's own works and where each stands, with the teacher's note when there is one. P2.6: edit; P2.11:
 * where an edit of a work on show stands; P2.7: delete a work never shown, or ask for one on show to be taken down.
 */
export default async function MyArtworksPage() {
  const profile = await requireProfile("/account/artworks");
  const works = await listMyArtworks();
  const canPost = profile.status === "active";

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
      <p className="text-sm">
        <Link href="/account" className="text-ink-soft underline underline-offset-2 hover:text-ink">
          ← Tài khoản
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">Tác phẩm của tôi</h1>
        {canPost && works.length > 0 && (
          <Link href="/account/artworks/new" className="font-semibold text-accent underline underline-offset-2">
            Đăng tranh mới
          </Link>
        )}
      </div>

      {works.length === 0 ? (
        <div className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
          <p>Em chưa gửi bức tranh nào.</p>
          {canPost ? (
            <Link
              href="/account/artworks/new"
              className="mt-4 inline-block rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
            >
              Đăng tranh đầu tiên
            </Link>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">Khi giáo viên xác nhận tài khoản, em sẽ đăng được tranh.</p>
          )}
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {works.map((w) => {
            const status = OWNER_STATUS[w.status];
            return (
              <li key={w.code} className="flex gap-4 rounded-xl border border-ink/10 bg-white/60 p-4">
                <div className="size-24 shrink-0 overflow-hidden rounded-lg bg-wall-deep sm:size-28">
                  {w.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- private signed link, valid an hour; next/image would bill each one
                    <img src={w.thumbUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="flex size-full items-center justify-center p-2 text-center text-xs text-ink-soft">
                      Chưa có ảnh xem trước
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold break-words">{w.title}</h2>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    Khu {themeLabel(w.theme)} · gửi ngày {DATE.format(new Date(w.submittedAt))} · mã{" "}
                    <span className="font-mono">{w.code}</span>
                  </p>
                  <p className="mt-2">
                    <span className={`inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${TONE[status.tone]}`}>
                      {status.label}
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-ink-soft">{status.detail}</p>
                  {w.reviewNote && w.status !== "pending" && w.status !== "approved" && (
                    <p className="mt-2 rounded-lg bg-wall-deep px-3 py-2 text-sm">
                      <span className="font-semibold">Giáo viên nhắn: </span>
                      {w.reviewNote}
                    </p>
                  )}
                  {w.edit?.status === "pending" && (
                    <p className="mt-2 rounded-lg bg-wall-deep px-3 py-2 text-sm">
                      Bản sửa đang chờ giáo viên duyệt. Triển lãm vẫn hiện bản cũ.
                    </p>
                  )}
                  {w.edit?.status === "rejected" && w.edit.reviewNote && (
                    <p className="mt-2 rounded-lg bg-wall-deep px-3 py-2 text-sm">
                      <span className="font-semibold">Giáo viên chưa nhận bản sửa: </span>
                      {w.edit.reviewNote}
                    </p>
                  )}
                  {/* Side by side with a gap: an approved work has both links, which otherwise run together. */}
                  <div className="flex flex-wrap items-baseline gap-x-4">
                    {canPost && canEdit(w.status) && (
                      <Link
                        href={`/account/artworks/${w.code}/edit`}
                        className={
                          w.status === "changes_requested"
                            ? "mt-3 inline-block rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent/90"
                            : "mt-2 inline-block text-sm font-semibold text-accent underline underline-offset-2"
                        }
                      >
                        {w.status === "changes_requested" ? "Sửa và gửi lại" : "Sửa"}
                      </Link>
                    )}
                    {w.status === "approved" && (
                      <Link
                        href={`/artworks/${w.code}`}
                        className="mt-2 inline-block text-sm font-semibold text-accent underline underline-offset-2"
                      >
                        Xem trong triển lãm
                      </Link>
                    )}
                  </div>
                  {removalKind(w.status) !== "none" && (
                    <RemovalControls
                      code={w.code}
                      kind={removalKind(w.status) as "delete" | "request"}
                      requested={w.removalRequestedAt !== null}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

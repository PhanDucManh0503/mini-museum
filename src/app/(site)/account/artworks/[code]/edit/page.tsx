import type { Metadata } from "next";
import Link from "next/link";
import { aiProvider } from "@/lib/ai";
import { canEdit } from "@/lib/artworks/editing";
import { OWNER_STATUS } from "@/lib/artworks/owner-status";
import { mayChooseMedium } from "@/lib/artworks/mediums";
import { getMyArtwork, getSiteSettings, listFandoms, listMediums, listSections } from "@/lib/artworks/repository";
import { mayChooseSection } from "@/lib/artworks/sections";
import { needsRulesConsent } from "@/lib/auth/rules-consent";
import { requireStudentCorner } from "@/lib/auth/session";
import { SiteNotice } from "../../site-notice";
import { CancelEdit } from "./cancel-edit";
import { EditForm } from "./edit-form";

export const metadata: Metadata = { title: "Sửa tranh", robots: { index: false } };

const DATE = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P2.6: a student edits a work that is waiting for review or that a teacher asked them to change, its process photos
 * and recording too (QV.3, 3D.7). P2.11: or one on show, whose edit waits for a teacher while the exhibition keeps the
 * version on show; the form starts from the edit they last sent, if any, which they can also cancel. A code that is
 * not a code is a 404 from src/proxy.ts; a work that is not theirs, or cannot be edited, gets an explanation here.
 */
export default async function EditArtworkPage({ params }: PageProps<"/account/artworks/[code]/edit">) {
  const { code } = await params;
  const profile = await requireStudentCorner(`/account/artworks/${code}/edit`);
  const work = await getMyArtwork(code);
  // A work on show: start from the edit last sent (waiting, or refused so the student can fix it), else from the work.
  const edit = work?.status === "approved" ? work.edit : null;
  const settings = await getSiteSettings();

  let refusal: string | null = null;
  if (!work) refusal = "Em không có bức tranh nào với mã này.";
  else if (!canEdit(work.status)) {
    refusal = `Tranh này đang ở trạng thái "${OWNER_STATUS[work.status].label}" nên không sửa được nữa.`;
  } else if (profile.status !== "active") {
    refusal =
      profile.status === "locked"
        ? "Tài khoản đang bị khoá nên chưa sửa được tranh."
        : "Tài khoản của em đang chờ giáo viên xác nhận nên chưa sửa được tranh.";
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-10">
      <p className="text-sm">
        <Link href="/account/artworks" className="text-ink-soft underline underline-offset-2 hover:text-ink">
          ← Tác phẩm của tôi
        </Link>
      </p>
      <h1 className="mt-3 font-display text-3xl font-bold">Sửa tranh</h1>

      {refusal || !work ? (
        <p className="mt-8 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{refusal}</p>
      ) : (
        <>
          <p className="mt-3 text-ink-soft">
            Mã tranh <span className="font-mono">{work.code}</span> giữ nguyên, nên link và mã QR của tranh không đổi.
            {work.status === "approved"
              ? " Tranh đang trưng bày: bản sửa của em chờ giáo viên duyệt, trong lúc đó triển lãm vẫn hiện bản cũ."
              : work.status === "changes_requested"
                ? " Sửa xong, tranh được gửi lại để giáo viên duyệt."
                : " Tranh vẫn chờ giáo viên duyệt như trước."}
          </p>
          {edit?.status === "pending" && (
            <p className="mt-4 rounded-lg bg-wall-deep px-4 py-3 text-sm">
              Em đã gửi một bản sửa ngày {DATE.format(new Date(edit.submittedAt))}, đang chờ giáo viên duyệt. Gửi lần nữa
              thì bản mới thay bản đó.
              {edit.newPicture && " Bản đó có ảnh mới: không chọn ảnh khác thì giữ ảnh ấy."}
            </p>
          )}
          {work.status === "approved" && <CancelEdit code={work.code} waiting={edit?.status === "pending"} />}
          <SiteNotice settings={settings} />
          {edit?.status === "rejected" && edit.reviewNote && (
            <p className="mt-4 rounded-lg bg-wall-deep px-4 py-3 text-sm">
              <span className="font-semibold">Giáo viên chưa nhận bản sửa trước: </span>
              {edit.reviewNote}
            </p>
          )}
          {work.status === "changes_requested" && work.reviewNote && (
            <p className="mt-4 rounded-lg bg-wall-deep px-4 py-3 text-sm">
              <span className="font-semibold">Giáo viên nhắn: </span>
              {work.reviewNote}
            </p>
          )}
          {/* Closed by admins (P3.14), or new rules to accept first (P2.2, the notice under the tabs): an edit is a
              submission too; cancelling one (above) still works. */}
          {settings.accepting && !needsRulesConsent(profile) && (
            <EditForm
              // Starts again from the work once the edit it showed is cancelled (CancelEdit).
              key={edit?.status === "pending" ? edit.submittedAt : "work"}
              code={work.code}
              mode={work.status === "approved" ? "propose" : work.status === "changes_requested" ? "resubmit" : "save"}
              // Open sections, and the one the work is in even if it has closed since (DB.11).
              sections={(await listSections()).filter((s) => mayChooseSection([s], s.id, { current: work.theme }))}
              // The same for the medium (P3.14).
              mediums={(await listMediums()).filter((m) =>
                mayChooseMedium([m], m.id, { current: work.medium ?? undefined }),
              )}
              fandoms={await listFandoms()}
              currentImageUrl={work.thumbUrl}
              extras={{
                processSteps: work.processSteps,
                hasVoice: work.hasVoice,
                pictureUrl: work.pictureUrl,
                voiceUrl: work.voiceUrl,
              }}
              aiOn={aiProvider() !== null}
              defaults={{
                title: (edit ?? work).title,
                theme: (edit ?? work).theme,
                medium: (edit ?? work).medium ?? "",
                fandom: (edit ?? work).fandom ?? "",
                description: (edit ?? work).description ?? "",
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

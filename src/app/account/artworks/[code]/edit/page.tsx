import type { Metadata } from "next";
import Link from "next/link";
import { canEdit } from "@/lib/artworks/editing";
import { OWNER_STATUS } from "@/lib/artworks/owner-status";
import { getMyArtwork, listFandoms } from "@/lib/artworks/repository";
import { requireProfile } from "@/lib/auth/session";
import { EditForm } from "./edit-form";

export const metadata: Metadata = { title: "Sửa tranh", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P2.6: a student edits a work that is waiting for review or that a teacher asked them to change. A code that is not
 * a code is a 404 from src/proxy.ts; a work that is not theirs, or cannot be edited, gets an explanation here.
 */
export default async function EditArtworkPage({ params }: PageProps<"/account/artworks/[code]/edit">) {
  const { code } = await params;
  const profile = await requireProfile(`/account/artworks/${code}/edit`);
  const work = await getMyArtwork(code);

  let refusal: string | null = null;
  if (!work) refusal = "Em không có bức tranh nào với mã này.";
  else if (!canEdit(work.status)) {
    refusal =
      work.status === "approved"
        ? "Tranh đã được duyệt và đang trưng bày nên em chưa tự sửa được. Muốn sửa gì, em nhờ giáo viên mỹ thuật nhé."
        : `Tranh này đang ở trạng thái "${OWNER_STATUS[work.status].label}" nên không sửa được nữa.`;
  } else if (profile.status !== "active") {
    refusal =
      profile.status === "locked"
        ? "Tài khoản đang bị khoá nên chưa sửa được tranh."
        : "Tài khoản của em đang chờ giáo viên xác nhận nên chưa sửa được tranh.";
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:py-16">
      <p className="text-sm">
        <Link href="/account/artworks" className="text-ink-soft underline underline-offset-2 hover:text-ink">
          ← Tác phẩm của tôi
        </Link>
      </p>
      <h1 className="mt-3 font-display text-3xl font-bold">Sửa tranh</h1>

      {refusal || !work ? (
        <p className="mt-8 rounded-lg bg-accent-soft px-4 py-3 text-sm text-accent">{refusal}</p>
      ) : (
        <>
          <p className="mt-3 text-ink-soft">
            Mã tranh <span className="font-mono">{work.code}</span> giữ nguyên, nên link và mã QR của tranh không đổi.
            {work.status === "changes_requested"
              ? " Sửa xong, tranh được gửi lại để giáo viên duyệt."
              : " Tranh vẫn chờ giáo viên duyệt như trước."}
          </p>
          {work.status === "changes_requested" && work.reviewNote && (
            <p className="mt-4 rounded-lg bg-wall-deep px-4 py-3 text-sm">
              <span className="font-semibold">Giáo viên nhắn: </span>
              {work.reviewNote}
            </p>
          )}
          <EditForm
            code={work.code}
            resubmits={work.status === "changes_requested"}
            fandoms={await listFandoms()}
            currentImageUrl={work.thumbUrl}
            original={work.original && { url: work.original.url }}
            processUrls={work.processUrls}
            defaults={{
              title: work.title,
              theme: work.theme,
              medium: work.medium ?? "",
              fandom: work.fandom ?? "",
              description: work.description ?? "",
            }}
          />
        </>
      )}
    </div>
  );
}

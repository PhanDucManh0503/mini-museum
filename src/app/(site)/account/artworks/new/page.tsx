import type { Metadata } from "next";
import Link from "next/link";
import { aiProvider } from "@/lib/ai";
import { acceptingMediums } from "@/lib/artworks/mediums";
import { getSiteSettings, listFandoms, listMediums, listSections } from "@/lib/artworks/repository";
import { acceptingSections } from "@/lib/artworks/sections";
import { requireStudentCorner } from "@/lib/auth/session";
import { SiteNotice } from "../site-notice";
import { SubmitForm } from "./submit-form";

export const metadata: Metadata = { title: "Đăng tranh", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

/** P2.4: a confirmed student posts a drawing. It waits for a teacher and is not public until approved. */
export default async function NewArtworkPage() {
  const profile = await requireStudentCorner("/account/artworks/new", { changes: true });
  const settings = await getSiteSettings();

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-10">
      <p className="text-sm">
        <Link href="/account" className="text-ink-soft underline underline-offset-2 hover:text-ink">
          ← Tài khoản
        </Link>
      </p>
      <h1 className="mt-3 font-display text-3xl font-bold">Đăng tranh</h1>
      <p className="mt-3 text-ink-soft">
        Tranh em gửi sẽ chờ giáo viên duyệt. Khi được duyệt, tranh mới hiện trong triển lãm, kèm tên hiển thị của em.
      </p>

      <SiteNotice settings={settings} />

      {profile.status === "active" ? (
        // Closed by admins (P3.14): the notice above says so; the server refuses a form left open anyway.
        settings.accepting && (
          <SubmitForm
            sections={acceptingSections(await listSections())}
            mediums={acceptingMediums(await listMediums())}
            fandoms={await listFandoms()}
            aiOn={aiProvider() !== null}
          />
        )
      ) : (
        <p className="mt-8 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          {profile.status === "pending"
            ? "Tài khoản của em đang chờ giáo viên xác nhận nên chưa đăng được tranh. Em hãy hỏi giáo viên mỹ thuật nhé."
            : "Tài khoản đang bị khoá nên chưa đăng được tranh."}
        </p>
      )}
    </div>
  );
}

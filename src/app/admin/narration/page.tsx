import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/admin/access";
import { loadNarrationEditor, loadNarrationList } from "@/lib/admin/narration/read";
import { voiceAvailable } from "@/lib/ai";
import { ArtworkCodeSchema } from "@/lib/artworks/schema";
import { artworkPath } from "@/lib/site";
import { AdminNav } from "../admin-nav";
import { NarrationEditor } from "./narration-editor";
import { NarrationList } from "./narration-list";

export const metadata: Metadata = { title: "Thuyết minh · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P3.7: the commentary of each work on show, the catalog's and the students'. The list shows which have a recording,
 * only a text the browser reads aloud, or nothing; `?ma=<code>` opens one work to write its commentary in Vietnamese
 * and English, upload a recording and listen to both before saving.
 */
export default async function NarrationPage({ searchParams }: { searchParams: Promise<{ ma?: string | string[] }> }) {
  await requireAdmin("/admin/narration");
  const { ma } = await searchParams;
  const code = ArtworkCodeSchema.safeParse(ma);
  const editor = code.success ? await loadNarrationEditor(code.data) : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">Thuyết minh</h1>
      <AdminNav current="/admin/narration" />

      {editor ? (
        <>
          <Link
            href="/admin/narration"
            className="mt-6 inline-flex items-center gap-1 text-sm font-semibold underline-offset-2 hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4" /> Tất cả tranh
          </Link>
          <div className="mt-4 flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail */}
            <img src={editor.work.thumbUrl} alt="" className="size-20 shrink-0 rounded-lg border border-ink/10 bg-wall-deep object-contain" />
            <div>
              <h2 className="font-display text-2xl font-semibold">{editor.work.title}</h2>
              <p className="text-sm text-ink-soft">
                {editor.work.artist} · mã {editor.work.code} ·{" "}
                <Link href={artworkPath(editor.work.code)} target="_blank" className="underline underline-offset-2">
                  xem trang tranh
                </Link>
              </p>
            </div>
          </div>
          <NarrationEditor editor={editor} voiceOn={voiceAvailable()} />
        </>
      ) : (
        <>
          {ma !== undefined && (
            <p role="alert" className="mt-6 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">
              Không có tranh nào đang triển lãm với mã này.
            </p>
          )}
          <p className="mt-6 text-sm text-ink-soft">
            Lời thuyết minh hiện ở trang tranh, tại điểm dừng của tour và trong phòng 3D. Tranh có file ghi âm thì phát
            file đó; chỉ có lời thì trình duyệt của người xem tự đọc (giọng mỗi máy một khác). Tranh chưa có gì xếp đầu.
          </p>
          <NarrationList works={await loadNarrationList()} />
        </>
      )}
    </div>
  );
}

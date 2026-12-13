import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { loadTourEditor } from "@/lib/admin/tour/read";
import { AdminNav } from "../admin-nav";
import { TourEditor } from "./tour-editor";

export const metadata: Metadata = { title: "Tour · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P3.6: the guided tour. Add and remove stops (any work on show, the catalog's or a student's), change their order,
 * and write what the guide says at each; saved in one go.
 */
export default async function TourAdminPage() {
  await requireAdmin("/admin/tour");
  const { tour, base, works } = await loadTourEditor();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">Tour</h1>
      <AdminNav current="/admin/tour" />

      <p className="mt-6 text-sm text-ink-soft">
        Tour người xem đi ở trang{" "}
        <Link href="/tour" target="_blank" className="underline underline-offset-2">
          /tour
        </Link>
        , từng tranh một kèm lời dẫn.{" "}
        {base
          ? "Đang sửa tour đã lưu."
          : "Đây là tour mặc định viết sẵn trong code; lưu lần đầu thì tour chuyển vào cơ sở dữ liệu."}
      </p>
      <p
        role="note"
        className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
      >
        Các tranh trong tour được treo đầu tiên, theo đúng thứ tự này: thứ tự tour quyết định{" "}
        <strong>số trên nhãn in</strong> (trang{" "}
        <Link href="/admin/labels" target="_blank" className="underline underline-offset-2">
          In nhãn
        </Link>
        ) và thứ tự tranh trong phòng 3D. Nhãn đã in và dán rồi thì sau khi đổi tour cần in lại.
      </p>

      <TourEditor saved={tour} base={base} works={works} />
    </div>
  );
}

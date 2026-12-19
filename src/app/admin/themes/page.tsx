import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { loadSectionsEditor } from "@/lib/admin/themes/read";
import { SectionsEditor } from "./sections-editor";

export const metadata: Metadata = { title: "Khu trưng bày · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * DB.11: the exhibition's sections. Rename, describe, reorder, open or close one to new works, pick its letter and
 * room colours, add one (saved in one go); move a section's works to another, delete an empty one (at once).
 */
export default async function SectionsAdminPage() {
  await requireAdmin("/admin/themes");
  const editor = await loadSectionsEditor();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Khu trưng bày</h1>

      <p className="mt-6 text-sm text-ink-soft">
        Mỗi tranh thuộc một khu. Khu là một nhóm lọc ở trang{" "}
        <Link href="/gallery" target="_blank" className="underline underline-offset-2">
          Triển lãm
        </Link>
        , một lựa chọn khi học sinh đăng tranh (theo thứ tự ở đây), và một dãy phòng trong phòng 3D. Khu ngừng nhận
        tranh thì học sinh không chọn được cho tranh mới, còn tranh đã có vẫn trưng bày.
      </p>
      <p
        role="note"
        className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
      >
        Chữ cái của khu đứng đầu <strong>mã phòng 3D</strong> (vd. G.2). Đổi chữ cái, hay chuyển tranh sang khu khác,
        thì mã phòng và vị trí tranh trong phòng 3D đổi theo: nhãn đã in (trang{" "}
        <Link href="/admin/labels" target="_blank" className="underline underline-offset-2">
          In nhãn
        </Link>
        ) có thể cần in lại.
      </p>

      {editor ? (
        <SectionsEditor saved={editor.rows} base={editor.base} counts={editor.counts} />
      ) : (
        <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Chưa đọc được danh sách khu. Tải lại trang sau ít phút.
        </p>
      )}
    </div>
  );
}

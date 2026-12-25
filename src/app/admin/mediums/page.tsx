import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { loadMediumsEditor } from "@/lib/admin/mediums/read";
import { MediumsEditor } from "./mediums-editor";

export const metadata: Metadata = { title: "Chất liệu · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P3.14: what works are drawn with, as admins keep them in the `mediums` table: names, the AI's hint, the artwork
 * page's prompt on how to look, whether new works may take one, and the order; saved in one go. A medium no work uses
 * can be deleted at once.
 */
export default async function MediumsAdminPage() {
  await requireAdmin("/admin/mediums");
  const editor = await loadMediumsEditor();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Chất liệu</h1>

      <p className="mt-6 text-sm text-ink-soft">
        Chất liệu là thứ học sinh dùng để vẽ (bút bi, chì màu, màu nước…). Học sinh chọn chất liệu khi đăng tranh (theo
        thứ tự ở đây), người xem lọc tranh theo chất liệu ở trang{" "}
        <Link href="/gallery" target="_blank" className="underline underline-offset-2">
          Triển lãm
        </Link>
        , và AI (khi bật) gợi ý chất liệu khi xem tranh chờ duyệt.
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-soft">
        <li>
          <strong className="text-ink">Mã</strong>: chỉ đặt khi thêm chất liệu, sau đó không đổi được (tranh lưu chất
          liệu theo mã).
        </li>
        <li>
          <strong className="text-ink">Tên</strong> và <strong className="text-ink">tên tiếng Anh</strong>: hiện trong
          form đăng tranh, bộ lọc và trang tranh.
        </li>
        <li>
          <strong className="text-ink">Gợi ý cho AI</strong>: viết bằng tiếng Anh, tả tranh vẽ bằng chất liệu này trông
          ra sao, để AI đoán đúng chất liệu. Người xem không thấy.
        </li>
        <li>
          <strong className="text-ink">Cách xem tranh</strong> (không bắt buộc): lời gợi ý ở trang tranh, chỉ người xem
          nên nhìn gì ở một tranh vẽ bằng chất liệu này.
        </li>
        <li>
          <strong className="text-ink">Nhận tranh mới</strong>: bỏ chọn thì học sinh không chọn chất liệu này cho tranh
          mới nữa, còn tranh đã có vẫn giữ. Chỉ xoá được chất liệu chưa tranh nào dùng.
        </li>
      </ul>

      {editor ? (
        <MediumsEditor saved={editor.rows} base={editor.base} counts={editor.counts} />
      ) : (
        <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Chưa đọc được danh sách chất liệu. Tải lại trang sau ít phút.
        </p>
      )}
    </div>
  );
}

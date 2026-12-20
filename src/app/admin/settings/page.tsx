import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/access";
import { loadSettingsEditor } from "@/lib/admin/settings/read";
import { SettingsEditor } from "./settings-editor";

export const metadata: Metadata = { title: "Cài đặt · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P3.14: what admins set for the whole site, kept in the `site_settings` table: whether students may send works and
 * edits, a notice for them, how many works one student may send a day, and the monthly AI budget.
 */
export default async function SettingsAdminPage() {
  await requireAdmin("/admin/settings");
  const editor = await loadSettingsEditor();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Cài đặt</h1>
      <p className="mt-6 text-sm text-ink-soft">
        Cài đặt chung cho cả trang. Lưu xong là có hiệu lực ngay: lần gửi tranh tiếp theo của học sinh đã theo cài đặt
        mới.
      </p>

      {editor ? (
        <SettingsEditor saved={editor.settings} base={editor.base} />
      ) : (
        <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Chưa đọc được cài đặt. Tải lại trang sau ít phút.
        </p>
      )}
    </div>
  );
}

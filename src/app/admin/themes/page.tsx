import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/access";
import { loadPalettes, loadSectionsEditor } from "@/lib/admin/themes/read";
import { listArtworks } from "@/lib/artworks/repository";
import { sectionCover } from "@/lib/artworks/section-cover";
import { supabaseConfig } from "@/lib/supabase/server";
import { PalettesEditor } from "./palettes-editor";
import { SectionsEditor } from "./sections-editor";

export const metadata: Metadata = { title: "Khu trưng bày · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * DB.11, DB.12: the exhibition's sections as a short list, each linking to its own page (/admin/themes/[id]) where it
 * is edited. Here: the order and new sections (saved in one go); moving a section's works to another and deleting an
 * empty one (at once); the 3D rooms' palettes.
 */
export default async function SectionsAdminPage() {
  await requireAdmin("/admin/themes");
  const [editor, palettes, works] = await Promise.all([loadSectionsEditor(), loadPalettes(), listArtworks()]);

  // Each section's picture, as the home page and the gallery show it.
  const url = supabaseConfig()?.url;
  const covers: Record<string, string | null> = {};
  const usedBy: Record<string, string[]> = {};
  for (const row of editor?.rows ?? []) {
    const extra = editor?.extra[row.id];
    const cover = sectionCover(
      { coverCode: extra?.coverCode ?? undefined, coverPath: extra?.coverPath ?? undefined },
      works.filter((w) => w.theme === row.id),
      url,
    );
    covers[row.id] = !cover
      ? null
      : cover.kind === "picture"
        ? cover.url
        : (cover.artwork.textureUrl ?? cover.artwork.imageUrl);
    (usedBy[row.palette] ??= []).push(row.label);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Khu trưng bày</h1>

      <p className="mt-6 text-sm text-ink-soft">
        Mỗi tranh thuộc một khu. Khu là một nhóm lọc ở trang{" "}
        <Link href="/gallery" target="_blank" className="underline underline-offset-2">
          Triển lãm
        </Link>
        , một lựa chọn khi học sinh đăng tranh (theo thứ tự ở đây), và một dãy phòng trong phòng 3D. Khu ngừng nhận
        tranh thì học sinh không chọn được cho tranh mới, còn tranh đã có vẫn trưng bày. Ảnh của khu (tranh admin chọn,
        ảnh tải lên, hoặc tranh đầu tiên) hiện ở trang chủ và đầu trang của khu.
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

      {editor && palettes ? (
        <>
          <SectionsEditor
            saved={editor.rows}
            base={editor.base}
            counts={editor.counts}
            palettes={palettes.palettes}
            covers={covers}
          />
          <div className="mt-8">
            <PalettesEditor palettes={palettes.palettes} bases={palettes.bases} usedBy={usedBy} />
          </div>
        </>
      ) : (
        <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Chưa đọc được danh sách khu. Tải lại trang sau ít phút.
        </p>
      )}
    </div>
  );
}

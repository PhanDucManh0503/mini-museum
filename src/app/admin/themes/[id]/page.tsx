import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/admin/access";
import { loadPalettes, loadSectionWorks, loadSectionsEditor } from "@/lib/admin/themes/read";
import { sectionPictureUrl } from "@/lib/artworks/section-cover";
import { SectionIdSchema } from "@/lib/artworks/sections";
import { supabaseConfig } from "@/lib/supabase/server";
import { SectionEditor } from "./section-editor";

export const metadata: Metadata = { title: "Sửa khu · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * DB.12: one section in full. Its names, descriptions and introduction in both languages, letter, room palette,
 * whether it takes new works and its picture (none, one of its works, or an uploaded one), saved in one go; its works,
 * moved to another section a few at a time, and works of other sections brought here. A section that does not exist
 * answers 404 (src/proxy.ts checks before the page renders; notFound() below is the fallback).
 */
export default async function SectionAdminPage({ params }: PageProps<"/admin/themes/[id]">) {
  const { id } = await params;
  const valid = SectionIdSchema.safeParse(id);
  await requireAdmin(`/admin/themes/${valid.success ? valid.data : ""}`);
  if (!valid.success) notFound();

  const [editor, palettes, works] = await Promise.all([
    loadSectionsEditor(),
    loadPalettes(),
    loadSectionWorks(valid.data),
  ]);
  const row = editor?.rows.find((r) => r.id === valid.data);
  if (editor && !row) notFound();
  const extra = editor?.extra[valid.data];
  const url = supabaseConfig()?.url;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10">
      <Link
        href="/admin/themes"
        className="inline-flex items-center gap-1 text-sm font-semibold underline-offset-2 hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" /> Tất cả các khu
      </Link>
      <h1 className="mt-4 font-display text-3xl font-bold">{row ? `Khu ${row.label}` : "Sửa khu"}</h1>

      {editor && row && extra && palettes ? (
        <SectionEditor
          section={{ ...row, ...extra }}
          sections={editor.rows}
          counts={editor.counts}
          palettes={palettes.palettes}
          works={works}
          pictureUrl={extra.coverPath && url ? sectionPictureUrl(url, extra.coverPath) : null}
        />
      ) : (
        <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Chưa đọc được khu này. Tải lại trang sau ít phút.
        </p>
      )}
    </div>
  );
}

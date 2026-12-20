"use server";

import { refresh } from "next/cache";
import { publicPagesChanged } from "@/lib/artworks/public-pages";
import { SectionIdSchema } from "@/lib/artworks/sections";
import { serverSupabase } from "@/lib/supabase/server";
import { currentAdmin } from "@/lib/admin/access";
import {
  deletePalette,
  deleteSection,
  deleteSectionPictures,
  moveSectionWorks,
  moveWorks,
  savePalette,
  saveSection,
  saveSections,
  startSectionPictureUpload,
} from "./apply";
import {
  isSectionPicturePathOf,
  paletteIdFrom,
  pictureFileProblem,
  readMoveWorksForm,
  readPaletteForm,
  readSectionForm,
  readSectionsForm,
} from "./form";
import { loadSectionWorks, type SectionWork } from "./read";

export type SectionsState = { error?: string; saved?: string };

const NOT_ADMIN = "Chỉ tài khoản admin mới sửa được các khu.";
const NO_SUPABASE = "Supabase is not configured";
const FAILED = "Chưa làm được, thử lại sau ít phút.";
const GONE = "Khu này không còn nữa, có thể người khác vừa xoá. Tải lại trang để xem danh sách mới.";

/**
 * The sections and palettes change the gallery's filters and section pages, the home page, the posting form, the 3D
 * rooms and the printed room codes.
 */
function sectionsChanged(): void {
  publicPagesChanged();
  refresh();
}

/** Saves the whole list from /admin/themes (DB.11). See ./apply.ts. */
export async function saveSectionsAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readSectionsForm(form);
  if ("error" in read) return read;

  const supabase = await serverSupabase();
  const result = supabase
    ? await saveSections(supabase, read.rows, read.base)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        error:
          "Danh sách khu vừa được người khác thay đổi nên chưa lưu bản này. Ghi lại phần vừa sửa nếu cần, rồi tải " +
          "lại trang để sửa tiếp trên bản mới.",
      };
    }
    if (result.reason === "invalid") return { error: "Danh sách khu có chỗ chưa hợp lệ, kiểm tra lại từng khu." };
    console.error("[themes] save failed", result.error);
    return { error: FAILED };
  }
  sectionsChanged();
  return { saved: "Đã lưu các khu. Trang triển lãm, form đăng tranh và phòng 3D đã cập nhật." };
}

/** Moves every work of one section to another (`from`, `to` in the form). */
export async function moveSectionWorksAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const from = SectionIdSchema.safeParse(form.get("from"));
  const to = SectionIdSchema.safeParse(form.get("to"));
  if (!from.success || !to.success || from.data === to.data) return { error: "Chọn khu muốn chuyển tranh sang." };

  const supabase = await serverSupabase();
  const result = supabase
    ? await moveSectionWorks(supabase, from.data, to.data)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "missing") return { error: GONE };
    console.error("[themes] move failed", result.error);
    return { error: FAILED };
  }
  sectionsChanged();
  return { saved: `Đã chuyển ${result.moved} tranh sang khu mới.` };
}

/** Deletes a section with no works (`id` in the form). */
export async function deleteSectionAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const id = SectionIdSchema.safeParse(form.get("id"));
  if (!id.success) return { error: GONE };

  const supabase = await serverSupabase();
  const result = supabase
    ? await deleteSection(supabase, id.data)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "missing") return { error: GONE };
    if (result.reason === "has_works") {
      return { error: "Khu còn tranh (có thể học sinh vừa đăng). Chuyển hết tranh sang khu khác rồi xoá." };
    }
    if (result.reason === "last_open") {
      return { error: "Đây là khu duy nhất đang nhận tranh mới. Mở nhận tranh ở một khu khác trước khi xoá." };
    }
    console.error("[themes] delete failed", result.error);
    return { error: FAILED };
  }
  if (result.picture && supabase) await deleteSectionPictures(supabase, [result.picture]);
  sectionsChanged();
  return { saved: "Đã xoá khu." };
}

// ─── One section's page (DB.12) ─────────────────────────────────────────────────────────────────────────────

/**
 * Step one of giving a section an uploaded picture: a signed link for the admin's browser to upload the WebP it made
 * straight to storage. The file is the section's only once the section is saved with its path.
 */
export async function startSectionPictureUploadAction(
  id: unknown,
  file: { type: string; size: number },
): Promise<{ path: string; token: string } | { error: string }> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const section = SectionIdSchema.safeParse(id);
  if (!section.success) return { error: GONE };
  const problem = pictureFileProblem(file);
  if (problem) return { error: problem };
  const supabase = await serverSupabase();
  const started = supabase ? await startSectionPictureUpload(supabase, section.data) : { error: NO_SUPABASE };
  if ("error" in started) {
    console.error("[themes] could not start an upload", started.error);
    return { error: "Chưa tải ảnh lên được, thử lại sau ít phút." };
  }
  return started;
}

/** Saves one section from /admin/themes/[id]. See ./apply.ts. */
export async function saveSectionAction(form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readSectionForm(form);
  if ("error" in read) return read;
  const { section } = read;
  const supabase = await serverSupabase();
  if (!supabase) return { error: FAILED };

  const result = await saveSection(supabase, section);
  if (!result.ok) {
    // A picture uploaded for this save and not kept: nothing else knows its new, random path.
    if (section.coverPath && isSectionPicturePathOf(section.id, section.coverPath)) {
      const kept = await supabase.from("themes").select("cover_path").eq("id", section.id).maybeSingle();
      if (!kept.error && kept.data?.cover_path !== section.coverPath) {
        await deleteSectionPictures(supabase, [section.coverPath]);
      }
    }
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        error:
          "Khu này vừa được người khác lưu nên chưa lưu bản này. Ghi lại phần vừa sửa nếu cần, rồi tải lại trang " +
          "để sửa tiếp trên bản mới.",
      };
    }
    if (result.reason === "missing") {
      return {
        error: section.coverPath
          ? "Ảnh tải lên chưa có trong kho, hoặc khu vừa bị xoá. Chọn lại ảnh rồi lưu, hoặc tải lại trang."
          : GONE,
      };
    }
    if (result.reason === "letter_taken") {
      return { error: `Chữ cái ${section.letter} đã thuộc khu khác, chọn chữ khác.` };
    }
    if (result.reason === "no_palette") return { error: "Bộ màu này vừa bị xoá, chọn bộ màu khác." };
    if (result.reason === "invalid") {
      return {
        error:
          "Chưa lưu được: ảnh khu phải là tranh đang trưng bày của khu này, và phải còn ít nhất một khu nhận tranh " +
          "mới. Kiểm tra lại, hoặc tải lại trang.",
      };
    }
    console.error("[themes] section save failed", result.error);
    return { error: FAILED };
  }
  if (result.replacedPicture) await deleteSectionPictures(supabase, [result.replacedPicture]);
  sectionsChanged();
  return { saved: "Đã lưu khu. Trang triển lãm, form đăng tranh và phòng 3D đã cập nhật." };
}

/** Moves the works picked (`codes`) to section `to`, from a section's page. */
export async function moveWorksAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readMoveWorksForm(form);
  if ("error" in read) return read;

  const supabase = await serverSupabase();
  const result = supabase
    ? await moveWorks(supabase, read.codes, read.to)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "missing") return { error: GONE };
    console.error("[themes] move failed", result.error);
    return { error: FAILED };
  }
  sectionsChanged();
  return { saved: `Đã chuyển ${result.moved} tranh.` };
}

/** The works of another section, for "Thêm tranh từ khu khác" on a section's page. */
export async function sectionWorksAction(id: unknown): Promise<{ works: SectionWork[] } | { error: string }> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const section = SectionIdSchema.safeParse(id);
  if (!section.success) return { error: GONE };
  const works = await loadSectionWorks(section.data);
  return works ? { works } : { error: "Chưa đọc được tranh của khu này, thử lại sau ít phút." };
}

// ─── Palettes (DB.12) ───────────────────────────────────────────────────────────────────────────────────────

/** Saves a palette admins made, or makes a new one (its id from its name). */
export async function savePaletteAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const read = readPaletteForm(form);
  if ("error" in read) return read;
  const supabase = await serverSupabase();
  if (!supabase) return { error: FAILED };

  let id = read.palette.id;
  if (!id) {
    const taken = await supabase.from("palettes").select("id");
    if (taken.error) {
      console.error("[palettes] ids unreadable", taken.error.message);
      return { error: FAILED };
    }
    id = paletteIdFrom(read.palette.label, new Set((taken.data ?? []).map((p) => String(p.id))));
  }
  const result = await savePalette(supabase, { ...read.palette, id });
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "stale") {
      return {
        error: read.palette.base
          ? "Bộ màu này vừa được người khác sửa hoặc xoá nên chưa lưu. Tải lại trang để sửa trên bản mới."
          : "Vừa có bộ màu khác cùng tên được tạo. Đổi tên rồi lưu lại.",
      };
    }
    if (result.reason === "builtin") return { error: "Bộ màu có sẵn không sửa được. Tạo bộ màu mới từ nó." };
    if (result.reason === "invalid") return { error: "Có màu chưa hợp lệ, chọn lại màu." };
    console.error("[palettes] save failed", result.error);
    return { error: FAILED };
  }
  sectionsChanged();
  return { saved: `Đã lưu bộ màu “${read.palette.label}”.` };
}

/** Deletes a palette admins made (`id` in the form). */
export async function deletePaletteAction(_: SectionsState, form: FormData): Promise<SectionsState> {
  if (!(await currentAdmin())) return { error: NOT_ADMIN };
  const id = form.get("id");
  if (typeof id !== "string" || !id) return { error: "Bộ màu này không còn nữa. Tải lại trang." };
  const supabase = await serverSupabase();
  const result = supabase
    ? await deletePalette(supabase, id)
    : ({ ok: false, reason: "failed", error: NO_SUPABASE } as const);
  if (!result.ok) {
    if (result.reason === "not_allowed") return { error: NOT_ADMIN };
    if (result.reason === "in_use") {
      return { error: "Có khu đang dùng bộ màu này (có thể vừa đổi). Đổi màu cho khu đó trước rồi xoá." };
    }
    if (result.reason === "builtin") return { error: "Bộ màu có sẵn không xoá được." };
    if (result.reason === "missing") return { error: "Bộ màu này không còn nữa. Tải lại trang." };
    console.error("[palettes] delete failed", result.error);
    return { error: FAILED };
  }
  sectionsChanged();
  return { saved: "Đã xoá bộ màu." };
}

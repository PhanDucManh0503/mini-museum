import { describe, expect, it, vi } from "vitest";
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
import type { PaletteForm, SectionForm, SectionRow } from "./form";

const rows: SectionRow[] = [
  { id: "anime", label: "Anime", en: "Anime", description: "Nhân vật anime", letter: "A", palette: "pastel",
    accepting: true, isNew: false },
  { id: "danh-nhan", label: "Danh nhân", en: "Famous people", description: "", letter: "D", palette: "co-dien",
    accepting: false, isNew: true },
];

const client = (answer: { data: unknown; error: { code: string; message: string } | null }) => {
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return answer;
  });
  return { rpc, client: { rpc } as unknown as Parameters<typeof saveSections>[0] };
};
const error = (code: string) => client({ data: null, error: { code, message: "x" } }).client;

describe("saving the sections", () => {
  it("sends the list in order and its base in one call, marking new ones, leaving out empty descriptions", async () => {
    const supabase = client({ data: "2026-12-19T04:00:00.5+00:00", error: null });
    const result = await saveSections(supabase.client, rows, "2026-12-19T03:21:14.236999+00:00");
    expect(result).toEqual({ ok: true, savedAt: "2026-12-19T04:00:00.5+00:00" });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_save_themes", {
      rows: [
        { id: "anime", label: "Anime", label_en: "Anime", description: "Nhân vật anime", letter: "A",
          palette: "pastel", accepting: true },
        { id: "danh-nhan", label: "Danh nhân", label_en: "Famous people", letter: "D", palette: "co-dien",
          accepting: false, new: true },
      ],
      base: "2026-12-19T03:21:14.236999+00:00",
    });
  });

  it("tells a refusal from a save on top of someone else's, an invalid list and a failure", async () => {
    const fail = (code: string) => saveSections(error(code), rows, "t");
    expect(await fail("42501")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await fail("40001")).toEqual({ ok: false, reason: "stale" });
    for (const code of ["22023", "23514", "23502", "23505", "23503"]) {
      expect(await fail(code)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await fail("08006")).toEqual({ ok: false, reason: "failed", error: "x" });
    expect(await saveSections(client({ data: null, error: null }).client, rows, "t")).toMatchObject({
      reason: "failed",
    });
  });
});

describe("moving a section's works", () => {
  it("names both sections and gives how many moved", async () => {
    const supabase = client({ data: 3, error: null });
    expect(await moveSectionWorks(supabase.client, "game", "anime")).toEqual({ ok: true, moved: 3 });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_move_theme_works", { from_id: "game", to_id: "anime" });
  });

  it("tells a refusal from a section that is gone and a failure", async () => {
    expect(await moveSectionWorks(error("42501"), "a", "b")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await moveSectionWorks(error("P0002"), "a", "b")).toEqual({ ok: false, reason: "missing" });
    expect(await moveSectionWorks(error("08006"), "a", "b")).toEqual({ ok: false, reason: "failed", error: "x" });
  });
});

describe("deleting a section", () => {
  it("deletes by id, and gives the picture uploaded for it", async () => {
    const supabase = client({ data: null, error: null });
    expect(await deleteSection(supabase.client, "danh-nhan")).toEqual({ ok: true, picture: null });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_delete_theme", { theme_id: "danh-nhan" });
    const withPicture = client({ data: "danh-nhan/a1.webp", error: null }).client;
    expect(await deleteSection(withPicture, "danh-nhan")).toEqual({ ok: true, picture: "danh-nhan/a1.webp" });
  });

  it("tells works still there from the last open section, a section that is gone and a failure", async () => {
    expect(await deleteSection(error("42501"), "x")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await deleteSection(error("23503"), "x")).toEqual({ ok: false, reason: "has_works" });
    expect(await deleteSection(error("P0001"), "x")).toEqual({ ok: false, reason: "last_open" });
    expect(await deleteSection(error("P0002"), "x")).toEqual({ ok: false, reason: "missing" });
    expect(await deleteSection(error("08006"), "x")).toEqual({ ok: false, reason: "failed", error: "x" });
  });
});

describe("saving one section", () => {
  const section: SectionForm = {
    id: "anime",
    label: "Anime",
    en: "Anime",
    description: "",
    intro: "Phòng anime",
    introEn: "",
    letter: "A",
    palette: "pastel",
    accepting: true,
    coverCode: "abc123",
    coverPath: null,
    base: "2026-12-19T03:21:14.236999+00:00",
  };

  it("sends every field and its base, and gives the new base and the picture it replaced", async () => {
    const supabase = client({
      data: { saved_at: "2026-12-19T04:00:00+00:00", replaced_picture: "anime/old.webp" },
      error: null,
    });
    expect(await saveSection(supabase.client, section)).toEqual({
      ok: true,
      savedAt: "2026-12-19T04:00:00+00:00",
      replacedPicture: "anime/old.webp",
    });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_save_theme", {
      theme_id: "anime",
      label: "Anime",
      label_en: "Anime",
      description: "",
      intro: "Phòng anime",
      intro_en: "",
      letter: "A",
      palette: "pastel",
      accepting: true,
      cover_code: "abc123",
      cover_path: null,
      base: "2026-12-19T03:21:14.236999+00:00",
    });
    const none = client({ data: { saved_at: "t", replaced_picture: null }, error: null }).client;
    expect(await saveSection(none, section)).toEqual({ ok: true, savedAt: "t", replacedPicture: null });
  });

  it("tells each refusal apart", async () => {
    const fail = (code: string) => saveSection(error(code), section);
    expect(await fail("42501")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await fail("40001")).toEqual({ ok: false, reason: "stale" });
    expect(await fail("P0002")).toEqual({ ok: false, reason: "missing" });
    expect(await fail("23505")).toEqual({ ok: false, reason: "letter_taken" });
    expect(await fail("23503")).toEqual({ ok: false, reason: "no_palette" });
    for (const code of ["22023", "23514", "23502"]) expect(await fail(code)).toEqual({ ok: false, reason: "invalid" });
    expect(await fail("08006")).toEqual({ ok: false, reason: "failed", error: "x" });
    expect(await saveSection(client({ data: null, error: null }).client, section)).toMatchObject({ reason: "failed" });
  });
});

describe("moving some works", () => {
  it("names the works and the section, and gives how many moved", async () => {
    const supabase = client({ data: 2, error: null });
    expect(await moveWorks(supabase.client, ["abc123", "def456"], "anime")).toEqual({ ok: true, moved: 2 });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_move_works", { codes: ["abc123", "def456"], to_id: "anime" });
  });

  it("tells a refusal from a section that is gone and a failure", async () => {
    expect(await moveWorks(error("42501"), ["abc123"], "b")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await moveWorks(error("P0002"), ["abc123"], "b")).toEqual({ ok: false, reason: "missing" });
    expect(await moveWorks(error("08006"), ["abc123"], "b")).toEqual({ ok: false, reason: "failed", error: "x" });
  });
});

describe("a section's uploaded pictures", () => {
  const storage = (answer: { data: unknown; error: { message: string } | null }) => {
    const createSignedUploadUrl = vi.fn(async (path: string) => {
      void path;
      return answer;
    });
    const remove = vi.fn(async (paths: string[]) => {
      void paths;
      return answer;
    });
    const from = vi.fn((bucket: string) => {
      void bucket;
      return { createSignedUploadUrl, remove };
    });
    return { from, createSignedUploadUrl, remove, client: { storage: { from } } as never };
  };

  it("are uploaded to a new path in the section's folder of the sections bucket", async () => {
    const s = storage({ data: { token: "tok" }, error: null });
    expect(await startSectionPictureUpload(s.client, "anime", "0F8E-12AB")).toEqual({
      path: "anime/0f8e-12ab.webp",
      token: "tok",
    });
    expect(s.from).toHaveBeenCalledWith("sections");
    expect(s.createSignedUploadUrl).toHaveBeenCalledWith("anime/0f8e-12ab.webp");
    expect(await startSectionPictureUpload(storage({ data: null, error: { message: "no" } }).client, "a")).toEqual({
      error: "no",
    });
  });

  it("are deleted when no longer used, nothing asked for none", async () => {
    const s = storage({ data: [], error: null });
    await deleteSectionPictures(s.client, []);
    expect(s.remove).not.toHaveBeenCalled();
    await deleteSectionPictures(s.client, ["anime/a.webp"]);
    expect(s.remove).toHaveBeenCalledWith(["anime/a.webp"]);
  });
});

describe("palettes", () => {
  const palette: PaletteForm = {
    id: "go-am",
    label: "Gỗ ấm",
    base: "",
    colours: {
      wall: "#ece3d3",
      accent: "#6e2b2b",
      floor: "#7a5236",
      floorLine: "#5f3f29",
      ceiling: "#f6f1e8",
      skirting: "#cbbfa9",
      light: "#ffd7a0",
      laylight: "#fff1d8",
      background: "#2a201a",
      bannerText: "#fbefe0",
      bannerSub: "#e8c9c0",
    },
  };

  it("saves a new one with no base, the colours under the table's names", async () => {
    const supabase = client({ data: "2026-12-19T04:00:00+00:00", error: null });
    expect(await savePalette(supabase.client, palette)).toEqual({ ok: true, savedAt: "2026-12-19T04:00:00+00:00" });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_save_palette", {
      palette_id: "go-am",
      label: "Gỗ ấm",
      colours: expect.objectContaining({ floor_line: "#5f3f29", banner_text: "#fbefe0", banner_sub: "#e8c9c0" }),
      base: null,
    });
    await savePalette(supabase.client, { ...palette, base: "t" });
    expect(supabase.rpc).toHaveBeenLastCalledWith("admin_save_palette", expect.objectContaining({ base: "t" }));
  });

  it("tells each refusal to save apart", async () => {
    const fail = (code: string) => savePalette(error(code), palette);
    expect(await fail("42501")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await fail("40001")).toEqual({ ok: false, reason: "stale" });
    expect(await fail("P0001")).toEqual({ ok: false, reason: "builtin" });
    expect(await fail("22023")).toEqual({ ok: false, reason: "invalid" });
    expect(await fail("23514")).toEqual({ ok: false, reason: "invalid" });
    expect(await fail("08006")).toEqual({ ok: false, reason: "failed", error: "x" });
  });

  it("deletes by id, and tells one in use from a built-in one, one gone and a failure", async () => {
    const supabase = client({ data: null, error: null });
    expect(await deletePalette(supabase.client, "go-am")).toEqual({ ok: true });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_delete_palette", { palette_id: "go-am" });
    expect(await deletePalette(error("42501"), "x")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await deletePalette(error("23503"), "x")).toEqual({ ok: false, reason: "in_use" });
    expect(await deletePalette(error("P0001"), "x")).toEqual({ ok: false, reason: "builtin" });
    expect(await deletePalette(error("P0002"), "x")).toEqual({ ok: false, reason: "missing" });
    expect(await deletePalette(error("08006"), "x")).toEqual({ ok: false, reason: "failed", error: "x" });
  });
});

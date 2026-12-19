import { describe, expect, it, vi } from "vitest";
import { deleteSection, moveSectionWorks, saveSections } from "./apply";
import type { SectionRow } from "./form";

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
    for (const code of ["22023", "23514", "23502", "23505"]) {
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
  it("deletes by id", async () => {
    const supabase = client({ data: null, error: null });
    expect(await deleteSection(supabase.client, "danh-nhan")).toEqual({ ok: true });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_delete_theme", { theme_id: "danh-nhan" });
  });

  it("tells works still there from the last open section, a section that is gone and a failure", async () => {
    expect(await deleteSection(error("42501"), "x")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await deleteSection(error("23503"), "x")).toEqual({ ok: false, reason: "has_works" });
    expect(await deleteSection(error("P0001"), "x")).toEqual({ ok: false, reason: "last_open" });
    expect(await deleteSection(error("P0002"), "x")).toEqual({ ok: false, reason: "missing" });
    expect(await deleteSection(error("08006"), "x")).toEqual({ ok: false, reason: "failed", error: "x" });
  });
});

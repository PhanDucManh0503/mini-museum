import { describe, expect, it, vi } from "vitest";
import { deleteMedium, saveMediums } from "./apply";
import type { MediumRow } from "./form";

const rows: MediumRow[] = [
  { id: "chi-mau", label: "Chì màu", en: "Coloured pencils", aiHint: "coloured pencils", looking: "Nhìn gần.",
    lookingEn: "Look closely.", accepting: true, isNew: false },
  { id: "sap-mau", label: "Sáp màu", en: "Crayons", aiHint: "wax crayons", looking: "", lookingEn: "",
    accepting: false, isNew: true },
];

const client = (answer: { data: unknown; error: { code: string; message: string } | null }) => {
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return answer;
  });
  return { rpc, client: { rpc } as unknown as Parameters<typeof saveMediums>[0] };
};
const error = (code: string) => client({ data: null, error: { code, message: "x" } }).client;

describe("saving the mediums", () => {
  it("sends the list in order and its base in one call, marking new ones, leaving out empty texts", async () => {
    const supabase = client({ data: "2026-12-19T04:00:00.5+00:00", error: null });
    const result = await saveMediums(supabase.client, rows, "2026-12-19T03:21:14.236999+00:00");
    expect(result).toEqual({ ok: true, savedAt: "2026-12-19T04:00:00.5+00:00" });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_save_mediums", {
      rows: [
        { id: "chi-mau", label: "Chì màu", label_en: "Coloured pencils", ai_hint: "coloured pencils",
          looking: "Nhìn gần.", looking_en: "Look closely.", accepting: true },
        { id: "sap-mau", label: "Sáp màu", label_en: "Crayons", ai_hint: "wax crayons", accepting: false, new: true },
      ],
      base: "2026-12-19T03:21:14.236999+00:00",
    });
  });

  it("saves on top of an empty list with no base", async () => {
    const supabase = client({ data: "2026-12-19T04:00:00+00:00", error: null });
    await saveMediums(supabase.client, [rows[1]], null);
    expect(supabase.rpc).toHaveBeenCalledWith("admin_save_mediums", expect.objectContaining({ base: null }));
  });

  it("tells a refusal from a save on top of someone else's, an invalid list and a failure", async () => {
    const fail = (code: string) => saveMediums(error(code), rows, "t");
    expect(await fail("42501")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await fail("40001")).toEqual({ ok: false, reason: "stale" });
    for (const code of ["22023", "23514", "23502"]) expect(await fail(code)).toEqual({ ok: false, reason: "invalid" });
    expect(await fail("08006")).toEqual({ ok: false, reason: "failed", error: "x" });
    expect(await saveMediums(client({ data: null, error: null }).client, rows, "t")).toMatchObject({
      reason: "failed",
    });
  });
});

describe("deleting a medium", () => {
  it("deletes by id", async () => {
    const supabase = client({ data: null, error: null });
    expect(await deleteMedium(supabase.client, "sap-mau")).toEqual({ ok: true });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_delete_medium", { medium_id: "sap-mau" });
  });

  it("tells a refusal from one in use, one that is gone and a failure", async () => {
    expect(await deleteMedium(error("42501"), "a")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await deleteMedium(error("23503"), "a")).toEqual({ ok: false, reason: "in_use" });
    expect(await deleteMedium(error("P0002"), "a")).toEqual({ ok: false, reason: "missing" });
    expect(await deleteMedium(error("08006"), "a")).toEqual({ ok: false, reason: "failed", error: "x" });
  });
});

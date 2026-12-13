import { describe, expect, it, vi } from "vitest";
import { saveTour } from "./apply";
import type { TourForm } from "./form";

const tour: TourForm = {
  title: "Tour chính",
  intro: "Giới thiệu",
  titleEn: "",
  introEn: "",
  stops: [
    { code: "abc123", note: "Mở đầu", noteEn: "Start" },
    { code: "def456", note: "", noteEn: "" },
  ],
};

const client = (answer: { data: unknown; error: { code: string; message: string } | null }) => {
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return answer;
  });
  return { rpc, client: { rpc } as unknown as Parameters<typeof saveTour>[0] };
};

describe("saving the tour", () => {
  it("sends the whole tour and its base in one call, leaving out empty notes", async () => {
    const supabase = client({ data: "2026-12-13T05:30:00.123456+00:00", error: null });
    const result = await saveTour(supabase.client, tour, "2026-12-13T05:21:14.236999+00:00");
    expect(result).toEqual({ ok: true, savedAt: "2026-12-13T05:30:00.123456+00:00" });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_save_tour", {
      tour_id: "main",
      title: "Tour chính",
      intro: "Giới thiệu",
      title_en: "",
      intro_en: "",
      stops: [{ code: "abc123", note: "Mở đầu", note_en: "Start" }, { code: "def456" }],
      base: "2026-12-13T05:21:14.236999+00:00",
    });
  });

  it("tells a refusal from a save on top of someone else's, an invalid tour and a failure", async () => {
    const fail = (code: string) => saveTour(client({ data: null, error: { code, message: "x" } }).client, tour, null);
    expect(await fail("42501")).toEqual({ ok: false, reason: "not_allowed" });
    expect(await fail("40001")).toEqual({ ok: false, reason: "stale" });
    expect(await fail("22023")).toEqual({ ok: false, reason: "invalid" });
    expect(await fail("23514")).toEqual({ ok: false, reason: "invalid" });
    expect(await fail("08006")).toEqual({ ok: false, reason: "failed", error: "x" });
    expect(await saveTour(client({ data: null, error: null }).client, tour, null)).toMatchObject({ reason: "failed" });
  });
});

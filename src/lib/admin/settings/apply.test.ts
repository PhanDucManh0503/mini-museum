import { describe, expect, it, vi } from "vitest";
import { saveSettings } from "./apply";

const client = (answer: { data: unknown; error: { code: string; message: string } | null }) => {
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return answer;
  });
  return { rpc, client: { rpc } as unknown as Parameters<typeof saveSettings>[0] };
};
const error = (code: string) => client({ data: null, error: { code, message: "x" } }).client;
const settings = { accepting: false, notice: "Tạm nghỉ", submissionsPerDay: 3, aiBudgetUsd: 7.5 };

describe("saving the settings", () => {
  it("sends all five settings, none for an empty notice, and the base in one call", async () => {
    const supabase = client({ data: "2026-12-20T02:00:00+00:00", error: null });
    expect(await saveSettings(supabase.client, settings, "2026-12-20T01:00:00+00:00")).toEqual({
      ok: true,
      savedAt: "2026-12-20T02:00:00+00:00",
    });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_save_settings", {
      settings: { accepting: false, notice: "Tạm nghỉ", notice_en: null, submissions_per_day: 3, ai_budget_usd: 7.5 },
      base: "2026-12-20T01:00:00+00:00",
    });
  });

  it("tells a refusal from a save on top of someone else's, invalid settings and a failure", async () => {
    const fail = (code: string) => saveSettings(error(code), settings, "t");
    expect(await fail("42501")).toEqual({ ok: false, reason: "not_allowed" });
    for (const code of ["40001", "P0002"]) expect(await fail(code)).toEqual({ ok: false, reason: "stale" });
    for (const code of ["22023", "23514", "23502"]) expect(await fail(code)).toEqual({ ok: false, reason: "invalid" });
    expect(await fail("08006")).toEqual({ ok: false, reason: "failed", error: "x" });
    expect(await saveSettings(client({ data: null, error: null }).client, settings, "t")).toMatchObject({
      reason: "failed",
    });
  });
});

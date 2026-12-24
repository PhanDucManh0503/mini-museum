import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveReports } from "./actions";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("@/lib/admin/access", () => ({ currentAdmin: async () => ({ id: "admin" }) }));
vi.mock("@/lib/admin/works/apply", () => ({ manageWork: async () => ({ ok: true, code: "abc123" }) }));
vi.mock("@/lib/artworks/public-pages", () => ({ publicPagesChanged: () => {} }));
vi.mock("@/lib/supabase/server", () => ({ serverSupabase: async () => ({ rpc }) }));

const seen = "2026-12-24T03:00:00.123456+00:00";
function form(extra: Record<string, string> = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ code: "abc123", seen, ...extra })) f.set(k, v);
  return f;
}
beforeEach(() => rpc.mockReset());

describe("resolveReports", () => {
  it("closes the reports the page showed, to the microsecond", async () => {
    rpc.mockResolvedValue({ data: 1, error: null });
    expect(await resolveReports({}, form())).toEqual({ done: "Đã đánh dấu báo cáo đã xử lý." });
    expect(rpc.mock.calls).toEqual([["admin_resolve_reports", { work_code: "abc123", seen_until: seen }]]);
  });

  it("works on a database that has not run the new schema.sql yet", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST202", message: "no function" } });
    rpc.mockResolvedValueOnce({ data: 1, error: null });
    expect(await resolveReports({}, form())).toHaveProperty("done");
    expect(rpc).toHaveBeenLastCalledWith("admin_resolve_reports", { work_code: "abc123" });
  });

  it("asks to look again when only newer reports are open, and says when the work is hidden already", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0004", message: "newer" } });
    expect((await resolveReports({}, form())).error).toMatch(/^Vừa có báo cáo mới/);
    const hiding = form({ hide: "on", artworkId: "10000000-0000-4000-8000-000000000001" });
    expect((await resolveReports({}, hiding)).error).toMatch(/^Đã ẩn tranh\. Vừa có báo cáo mới/);
  });

  it("closes nothing without knowing what the page showed", async () => {
    expect(await resolveReports({}, form({ seen: "" }))).toHaveProperty("error");
    expect(rpc).not.toHaveBeenCalled();
  });
});

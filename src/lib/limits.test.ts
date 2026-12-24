import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ sent: [] as string[], deleted: [] as string[], filters: [] as unknown[][] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/settings/read", () => ({ fetchSiteSettings: async () => ({ submissionsPerDay: 3 }) }));
vi.mock("@/lib/supabase/admin", () => ({
  adminSupabase: () => ({
    from: (table: string) => ({
      select: (column: string) => {
        const rows = table === "artworks" ? world.sent : world.deleted;
        const query = {
          eq: (k: string, v: string) => (world.filters.push([table, k, v]), query),
          gte: async (k: string, since: string) => ({
            data: k === column ? rows.filter((at) => at >= since).map((at) => ({ [column]: at })) : [],
            error: null,
          }),
        };
        return query;
      },
    }),
  }),
}));

import { checkReportLimit, checkSubmissionLimit, REPORTS_PER_HOUR } from "./limits";

const send = (address: string | null, times: number) =>
  Array.from({ length: times }, () => checkReportLimit(address)).filter(Boolean).length;

describe("checkSubmissionLimit", () => {
  // 15:00 on 24/12 in Vietnam.
  const now = new Date("2026-12-24T08:00:00Z");
  beforeEach(() => Object.assign(world, { sent: [], deleted: [], filters: [] }));

  it("lets a student post until the limit, works older than 24 hours aside", async () => {
    world.sent = ["2026-12-23T07:59:00Z", "2026-12-24T01:00:00Z", "2026-12-24T02:00:00Z"];
    expect(await checkSubmissionLimit("u1", now)).toEqual({ ok: true });
  });

  it("then says when the next one may be sent, in Vietnam time", async () => {
    world.sent = ["2026-12-24T02:00:00Z", "2026-12-24T01:10:20Z", "2026-12-24T03:00:00Z"];
    expect(await checkSubmissionLimit("u1", now)).toEqual({
      ok: false,
      message: "Trong 24 giờ em đăng được tối đa 3 tranh. Em đăng tiếp được từ 08:11 ngày 25/12 nhé.",
    });
  });

  it("waits for enough of them to pass when the admins have lowered the limit since", async () => {
    world.sent = ["2026-12-24T01:00:00Z", "2026-12-24T02:00:00Z", "2026-12-24T03:00:00Z", "2026-12-24T04:00:00Z"];
    expect(await checkSubmissionLimit("u1", now)).toMatchObject({ message: expect.stringContaining("09:00 ngày 25/12") });
  });

  it("still counts a work deleted since, by when it was sent, and only this student's", async () => {
    world.sent = ["2026-12-24T01:00:00Z", "2026-12-24T02:00:00Z"];
    world.deleted = ["2026-12-24T03:00:00Z"];
    expect(await checkSubmissionLimit("u1", now)).toMatchObject({ ok: false });
    expect(world.filters).toEqual([
      ["artworks", "owner_id", "u1"],
      ["audit_log", "actor_id", "u1"],
      ["audit_log", "action", "delete_own_work"],
    ]);
  });
});

describe("checkReportLimit", () => {
  it("lets a class behind one address report, then stops a loop", () => {
    expect(REPORTS_PER_HOUR).toBeGreaterThanOrEqual(40);
    expect(send("203.0.113.7", REPORTS_PER_HOUR + 5)).toBe(REPORTS_PER_HOUR);
  });

  it("counts each address on its own", () => {
    expect(send("203.0.113.8", 1)).toBe(1);
  });

  it("does not count senders whose address is unknown together", () => {
    expect(send(null, REPORTS_PER_HOUR + 5)).toBe(REPORTS_PER_HOUR + 5);
  });
});

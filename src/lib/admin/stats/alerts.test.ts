import { describe, expect, it } from "vitest";
import { STATS, waiting } from "./fixture";
import { alerts, unreadLists } from "./alerts";

/** The monthly AI budget the admins set (/admin/settings): the first one, 5 USD. */
const BUDGET = 5;

describe("what needs doing", () => {
  it("lists nothing to do when nothing waits and the AI stays in budget", () => {
    expect(alerts(STATS, BUDGET)).toEqual([]);
  });

  it("lists what waits, worst first, coloured by how long it has waited", () => {
    const list = alerts(
      waiting(
        { count: 3, oldest: "2026-12-10T07:00:00Z", over_48h: 1, flagged: 1 },
        { accounts: { count: 1, oldest: "2026-12-13T05:00:00Z" }, profiles: 2 },
      ), BUDGET,
    );
    expect(list.map((a) => [a.id, a.tone])).toEqual([
      ["works", "bad"],
      ["flagged", "mid"],
      ["profiles", "mid"],
      ["accounts", "good"],
    ]);
    expect(list[0].title).toBe("1/3 tranh chờ duyệt quá 48 giờ");
    expect(list[0].detail).toContain("3 ngày");
    expect(list[3].detail).toContain("2 giờ");
  });

  it("lists teachers waiting for admin rights apart from students (P3.12)", () => {
    const stats = waiting(
      { count: 0, oldest: null },
      { admin_requests: { count: 1, oldest: "2026-12-10T07:00:00Z" } },
    );
    const list = alerts(stats, BUDGET);
    expect(list).toEqual([
      expect.objectContaining({ id: "admin_requests", tone: "bad", title: "1 giáo viên xin quyền quản trị" }),
    ]);
    expect(list[0].href).toBe("/admin/accounts?xem=xin-quyen");
  });

  it("lists the works students asked to take down, coloured by the oldest request", () => {
    const list = alerts(STATS, BUDGET, { removals: { count: 2, oldest: "2026-12-10T07:00:00Z" } });
    expect(list).toEqual([expect.objectContaining({ id: "removals", tone: "bad", title: "2 tranh học sinh xin gỡ" })]);
    expect(list[0].href).toBe("/admin/artworks?trang_thai=xin_go");
    expect(list[0].detail).toContain("3 ngày");
    // None waiting, or not readable yet (schema.sql not run again): nothing to do.
    expect(alerts(STATS, BUDGET, { removals: { count: 0, oldest: null } })).toEqual([]);
    expect(alerts(STATS, BUDGET, { removals: null })).toEqual([]);
  });

  it("lists students' edits of works on show waiting for review, coloured by the oldest (P2.11)", () => {
    const list = alerts(STATS, BUDGET, { edits: { count: 1, oldest: "2026-12-10T07:00:00Z" } });
    expect(list).toEqual([
      expect.objectContaining({ id: "edits", tone: "bad", title: "1 bản sửa tranh đang trưng bày chờ duyệt" }),
    ]);
    expect(list[0].href).toBe("/admin/review#edits");
    expect(alerts(STATS, BUDGET, { edits: { count: 0, oldest: null } })).toEqual([]);
    expect(alerts(STATS, BUDGET, { edits: null })).toEqual([]);
  });

  it("lists reported works: red as soon as one is serious, otherwise by how long the oldest waited", () => {
    const serious = alerts(STATS, BUDGET, { reports: { works: 3, serious: 1, oldest: "2026-12-13T06:00:00Z" } });
    expect(serious).toEqual([
      expect.objectContaining({ id: "reports", tone: "bad", title: "3 tranh bị báo cáo, 1 cần xem ngay" }),
    ]);
    expect(serious[0].href).toBe("/admin/reports");
    const calm = alerts(STATS, BUDGET, { reports: { works: 1, serious: 0, oldest: "2026-12-13T05:00:00Z" } });
    expect(calm[0]).toMatchObject({ tone: "good", title: "1 tranh bị báo cáo" });
    expect(alerts(STATS, BUDGET, { reports: { works: 0, serious: 0, oldest: null } })).toEqual([]);
  });

  it("warns about the AI budget from 80% of it", () => {
    const spent = (cost_usd: number, budget = BUDGET) =>
      alerts({ ...STATS, ai_by_month: [{ month: "2026-12", checks: 1, cost_usd }] }, budget);
    expect(spent(3.9)).toEqual([]);
    expect(spent(4)[0]).toMatchObject({ id: "ai-budget", tone: "mid" });
    expect(spent(5)[0]).toMatchObject({ id: "ai-budget", tone: "bad", detail: "100% ngân sách 5 USD/tháng." });
    // The admins' budget, not a fixed one: 5 USD of a 10 USD budget is fine.
    expect(spent(5, 10)).toEqual([]);
    // Last month's spending does not count against this month.
    expect(alerts({ ...STATS, ai_by_month: [{ month: "2026-11", checks: 1, cost_usd: 9 }] }, BUDGET)).toEqual([]);
  });
});

describe("unreadLists", () => {
  it("names the lists that failed, not those read or not asked for", () => {
    expect(unreadLists({ reports: null, edits: { count: 0, oldest: null } })).toEqual(["báo cáo"]);
    expect(unreadLists({})).toEqual([]);
  });
});

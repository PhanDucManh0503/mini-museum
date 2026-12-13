import { describe, expect, it } from "vitest";
import { STATS, waiting } from "./fixture";
import { alerts } from "./alerts";

describe("what needs doing", () => {
  it("lists nothing to do when nothing waits and the AI stays in budget", () => {
    expect(alerts(STATS)).toEqual([]);
  });

  it("lists what waits, worst first, coloured by how long it has waited", () => {
    const list = alerts(
      waiting(
        { count: 3, oldest: "2026-12-10T07:00:00Z", over_48h: 1, flagged: 1 },
        { accounts: { count: 1, oldest: "2026-12-13T05:00:00Z" }, profiles: 2 },
      ),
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

  it("warns about the AI budget from 80% of it", () => {
    const spent = (cost_usd: number) => alerts({ ...STATS, ai_by_month: [{ month: "2026-12", checks: 1, cost_usd }] });
    expect(spent(3.9)).toEqual([]);
    expect(spent(4)[0]).toMatchObject({ id: "ai-budget", tone: "mid" });
    expect(spent(5)[0]).toMatchObject({ id: "ai-budget", tone: "bad" });
    // Last month's spending does not count against this month.
    expect(alerts({ ...STATS, ai_by_month: [{ month: "2026-11", checks: 1, cost_usd: 9 }] })).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { groupReports, summarizeReports, type OpenReportRow } from "./group";

const row = (code: string, reason: string, count: number, first: string, last = first): OpenReportRow => ({
  code,
  reason,
  count,
  first_at: `2026-12-${first}T08:00:00Z`,
  last_at: `2026-12-${last}T08:00:00Z`,
});

describe("groupReports", () => {
  it("puts one entry per work, serious reasons first, then the most reported, then the latest", () => {
    const works = groupReports([
      row("aaaaa1", "other", 9, "10"),
      row("bbbbb2", "other", 1, "11", "13"),
      row("ccccc3", "personal_info", 1, "12"),
      row("aaaaa1", "not_own_work", 2, "08", "12"),
      row("ddddd4", "other", 1, "11", "12"),
    ]);
    expect(works.map((w) => w.code)).toEqual(["ccccc3", "aaaaa1", "bbbbb2", "ddddd4"]);
    expect(works[1]).toMatchObject({
      total: 11,
      serious: false,
      firstAt: "2026-12-08T08:00:00Z",
      lastAt: "2026-12-12T08:00:00Z",
    });
    expect(works[1].reasons.map((r) => [r.reason, r.count])).toEqual([
      ["other", 9],
      ["not_own_work", 2],
    ]);
    expect(works[0].reasons[0].label).toContain("thông tin cá nhân");
  });

  it("skips a reason the page does not know", () => {
    expect(groupReports([row("aaaaa1", "spam", 3, "10")])).toEqual([]);
  });
});

describe("summarizeReports", () => {
  it("counts works, serious ones, and the oldest report", () => {
    expect(summarizeReports([row("aaaaa1", "bullying", 1, "11"), row("bbbbb2", "other", 4, "09")])).toEqual({
      works: 2,
      serious: 1,
      oldest: "2026-12-09T08:00:00Z",
    });
    expect(summarizeReports([])).toEqual({ works: 0, serious: 0, oldest: null });
  });
});

import { describe, expect, it } from "vitest";
import { STATS } from "./fixture";
import { everyDay, lastMonths, monthRows, parsePeriod, periodViews } from "./read";

describe("statistics in time", () => {
  it("shows every day and every month, with 0 where nothing happened", () => {
    expect(everyDay(STATS.since, STATS.today, STATS.views_by_day)).toEqual([
      { day: "2026-12-11", views: 0 },
      { day: "2026-12-12", views: 5 },
      { day: "2026-12-13", views: 0 },
    ]);
    expect(lastMonths("2026-01-31", 3)).toEqual(["2026-01", "2025-12", "2025-11"]);
    expect(monthRows(STATS).slice(0, 2)).toEqual([
      { month: "2026-12", sent: 0, approved: 0, aiChecks: 4, aiCostUsd: 0.0012 },
      { month: "2026-11", sent: 3, approved: 1, aiChecks: 0, aiCostUsd: 0 },
    ]);
  });

  it("reads the period from the address, 30 days unless it is one of the choices", () => {
    expect([parsePeriod("7"), parsePeriod("90"), parsePeriod("12"), parsePeriod(undefined)]).toEqual([7, 90, 30, 30]);
  });

  it("compares views only when the period before had enough of them", () => {
    expect(periodViews(STATS)).toEqual({ views: 5, change: null });
    expect(periodViews({ ...STATS, views_prev: 10 })).toEqual({ views: 5, change: -50 });
  });
});

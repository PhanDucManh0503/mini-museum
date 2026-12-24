import { describe, expect, it } from "vitest";
import { dashboardHref, parseDashboardQuery, statsFileHref } from "./views";

const IDS = ["anime", "manga", "game", "chan-dung"];

describe("parseDashboardQuery", () => {
  it("defaults to the overview, 30 days, every section", () => {
    expect(parseDashboardQuery({}, IDS)).toEqual({ view: "tong-quan", period: 30, theme: null });
    expect(parseDashboardQuery({ xem: "nope", ky: "12" }, IDS)).toEqual({ view: "tong-quan", period: 30, theme: null });
  });
  it("reads a part, a period and a section", () => {
    expect(parseDashboardQuery({ xem: "luot-xem", ky: "7", khu: "anime" }, IDS)).toEqual({
      view: "luot-xem",
      period: 7,
      theme: "anime",
    });
  });
  it("keeps the section filter to the views part only", () => {
    expect(parseDashboardQuery({ xem: "duyet", khu: "anime" }, IDS).theme).toBeNull();
    expect(parseDashboardQuery({ xem: "luot-xem", khu: "khong-co" }, IDS).theme).toBeNull();
  });
});

describe("dashboardHref", () => {
  it("leaves the defaults out", () => {
    expect(dashboardHref({ view: "tong-quan", period: 30, theme: null })).toBe("/admin");
  });
  it("keeps the choices that differ", () => {
    expect(dashboardHref({ view: "luot-xem", period: 90, theme: "game" })).toBe("/admin?xem=luot-xem&ky=90&khu=game");
    expect(dashboardHref({ view: "duyet", period: 30, theme: "game" })).toBe("/admin?xem=duyet");
  });
});

describe("statsFileHref", () => {
  it("asks for the period on the page", () => {
    expect(statsFileHref(90)).toBe("/api/admin/stats-xlsx?ky=90");
  });
});

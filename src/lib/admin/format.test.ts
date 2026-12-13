import { describe, expect, it } from "vitest";
import { day, dayTime, decimalsFor, int, num, pct, shortDay, signedPct, usd, waited } from "./format";

describe("dashboard formats", () => {
  it("writes numbers with a comma for thousands and a real minus sign", () => {
    expect([int(1234567), int(-3), num(1234.5, 2), pct(0.125, 1)]).toEqual(["1,234,567", "−3", "1,234.50", "12.5%"]);
    expect([signedPct(12.34), signedPct(-3), signedPct(0), signedPct(null)]).toEqual(["+12.3%", "−3.0%", "±0.0%", "—"]);
  });

  it("uses as many decimals as the numbers side by side need, at most 2", () => {
    expect([decimalsFor([1, 2]), decimalsFor([1, 2.5]), decimalsFor([1.25, 2]), decimalsFor([1.004])]).toEqual([
      0, 1, 2, 0,
    ]);
  });

  it("keeps a few cents of AI cost from reading as 0", () => {
    expect([usd(0), usd(0.0012), usd(4.2)]).toEqual(["0.00 USD", "0.0012 USD", "4.20 USD"]);
  });

  it("says waiting times the way people do", () => {
    expect([waited(0.5), waited(5.9), waited(47.9), waited(72)]).toEqual(["dưới 1 giờ", "5 giờ", "47 giờ", "3 ngày"]);
  });

  it("writes dates as YYYY-MM-DD in Vietnam time", () => {
    // 20:00 UTC is already the next morning in Vietnam (UTC+7).
    expect(day("2026-12-12T20:00:00Z")).toBe("2026-12-13");
    expect(dayTime("2026-12-12T20:05:00Z")).toBe("2026-12-13 03:05");
    expect(shortDay("2026-12-13")).toBe("12-13");
  });
});

import { describe, expect, it } from "vitest";
import { budgetTone, changePct, changeTone, MIN_BASE, waitTone } from "./thresholds";

describe("thresholds", () => {
  it("colours waiting by the 24- and 48-hour lines", () => {
    expect([null, 0, 23.9, 24, 47.9, 48].map(waitTone)).toEqual(["none", "good", "good", "mid", "mid", "bad"]);
  });

  it("colours AI spending by its share of the monthly budget", () => {
    expect([0, 3.99, 4, 4.99, 5, 8].map(budgetTone)).toEqual(["good", "good", "mid", "mid", "bad", "bad"]);
  });

  it("compares with the period before only from a base of MIN_BASE", () => {
    expect(changePct(5, MIN_BASE - 1)).toBeNull();
    expect(changePct(15, MIN_BASE)).toBe(50);
    expect(changePct(0, 20)).toBe(-100);
  });

  it("colours a change by the ±10% / +25% scale", () => {
    expect([null, 25, 24.9, 10, 9.9, -9.9, -10].map(changeTone)).toEqual([
      "none",
      "vgood",
      "good",
      "good",
      "mid",
      "mid",
      "bad",
    ]);
  });
});

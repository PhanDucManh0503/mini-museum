import { describe, expect, it } from "vitest";
import { numbersIn, onlyNumbersFrom } from "./grounded";

describe("numbers in an AI text", () => {
  it("reads numbers as they are written", () => {
    expect(numbersIn("Lượt xem 1,234, tăng +40.6% (chờ 20 giờ), từ 2026-11-14.")).toEqual([
      "1234",
      "40.6",
      "20",
      "2026",
      "11",
      "14",
    ]);
  });

  it("trusts a text only when every number in it is in the sources", () => {
    const sources = ["Lượt xem 3 ngày: 1,234.", "Chờ trung vị 16 giờ."];
    expect(onlyNumbersFrom("Trong 3 ngày có 1234 lượt xem, chờ 16 giờ.", sources)).toBe(true);
    expect(onlyNumbersFrom("Không có gì đáng chú ý.", sources)).toBe(true);
    // Rounded, added up or made up: not in the sources.
    expect(onlyNumbersFrom("Khoảng 1,200 lượt xem.", sources)).toBe(false);
    expect(onlyNumbersFrom("Tổng cộng 1250.", sources)).toBe(false);
  });
});

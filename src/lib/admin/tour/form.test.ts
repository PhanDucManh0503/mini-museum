import { describe, expect, it } from "vitest";
import { readTourForm, tourKey, type TourForm } from "./form";

const tour: TourForm = {
  title: "Tour chính",
  intro: "",
  titleEn: "",
  introEn: "",
  stops: [
    { code: "abc123", note: "Mở đầu", noteEn: "" },
    { code: "def456", note: "", noteEn: "" },
  ],
};

function form(value: unknown, base = "") {
  const f = new FormData();
  f.set("tour", typeof value === "string" ? value : JSON.stringify(value));
  f.set("base", base);
  return f;
}

describe("the tour form", () => {
  it("reads the tour and its base, trimming every text", () => {
    const read = readTourForm(form({ ...tour, title: "  Tour chính  " }, "2026-12-13T05:21:14.236999+00:00"));
    expect(read).toEqual({ tour, base: "2026-12-13T05:21:14.236999+00:00" });
    // The default tour has never been saved: no base.
    expect(readTourForm(form(tour))).toMatchObject({ base: null });
  });

  it("refuses a tour without a name or stops, or with a work twice", () => {
    expect(readTourForm(form({ ...tour, title: "   " }))).toEqual({ error: "Tour cần có tên." });
    expect(readTourForm(form({ ...tour, stops: [] }))).toEqual({ error: "Tour cần ít nhất một điểm dừng." });
    expect(readTourForm(form({ ...tour, stops: [tour.stops[0], tour.stops[0]] }))).toEqual({
      error: "Mỗi tranh chỉ có ở một điểm dừng.",
    });
  });

  it("says which stop has the problem", () => {
    const long = { ...tour, stops: [tour.stops[0], { code: "def456", note: "a".repeat(501), noteEn: "" }] };
    expect(readTourForm(form(long))).toEqual({ error: "Điểm dừng 2: Lời dẫn dài quá 500 ký tự." });
    const bad = { ...tour, stops: [{ code: "ABC123", note: "", noteEn: "" }] };
    expect(readTourForm(form(bad))).toEqual({ error: "Điểm dừng 1: Mã tác phẩm gồm 6 ký tự a-z, 0-9" });
  });

  it("asks to reload when the page sent something that is not a tour", () => {
    expect(readTourForm(form("{not json"))).toEqual({ error: "Không đọc được tour, tải lại trang rồi thử lại." });
    expect(readTourForm(new FormData())).toHaveProperty("error");
  });

  it("knows a tour is unchanged when only spaces differ, and changed when the order does", () => {
    expect(tourKey({ ...tour, title: "Tour chính " })).toBe(tourKey(tour));
    expect(tourKey({ ...tour, stops: [...tour.stops].reverse() })).not.toBe(tourKey(tour));
  });
});

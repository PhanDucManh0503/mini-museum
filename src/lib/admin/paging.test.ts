import { describe, expect, it } from "vitest";
import { pageCount, pageLinks, pageOf, pageRange, parsePage, parsePageSize, sizeParam } from "./paging";

describe("parsePage", () => {
  it("reads a whole number of at least 1", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(["2", "5"])).toBe(2);
  });
  it("falls back to 1 for anything else", () => {
    for (const raw of [undefined, "", "0", "-1", "1.5", "abc", "9999999"]) expect(parsePage(raw)).toBe(1);
  });
});

describe("pageCount and pageRange", () => {
  it("counts pages, at least one", () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(20, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });
  it("gives inclusive row indexes", () => {
    expect(pageRange(1, 20)).toEqual([0, 19]);
    expect(pageRange(3, 10)).toEqual([20, 29]);
  });
});

describe("pageOf", () => {
  const items = Array.from({ length: 45 }, (_, i) => i);
  it("cuts one page", () => {
    expect(pageOf(items, 2, 20)).toMatchObject({ items: items.slice(20, 40), page: 2, pages: 3, total: 45 });
  });
  it("shows the last page for a page past the end", () => {
    expect(pageOf(items, 9, 20)).toMatchObject({ items: [40, 41, 42, 43, 44], page: 3 });
  });
});

describe("pageLinks", () => {
  it("lists every page of a short list", () => {
    expect(pageLinks(1, 4)).toEqual([1, 2, 3, 4]);
  });
  it("puts gaps around the current page in a long list", () => {
    expect(pageLinks(10, 20)).toEqual([1, null, 8, 9, 10, 11, 12, null, 20]);
    expect(pageLinks(1, 20)).toEqual([1, 2, 3, null, 20]);
  });
});

describe("the rows a page", () => {
  it("reads one of the sizes on offer", () => {
    for (const s of [5, 10, 20, 50]) expect(parsePageSize(String(s), 20)).toBe(s);
    expect(parsePageSize(["50", "5"], 20)).toBe(50);
  });
  it("keeps the list's own size for anything else", () => {
    for (const raw of [undefined, "", "0", "7", "100", "20.0x", "abc", "-5"]) expect(parsePageSize(raw, 10)).toBe(10);
  });
  it("leaves the list's own size out of the address", () => {
    expect(sizeParam(20, 20)).toBeUndefined();
    expect(sizeParam(5, 20)).toBe("5");
  });
});

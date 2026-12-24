import { describe, expect, it } from "vitest";
import { pageCount, pageLinks, pageOf, pageRange, parsePage, parsePageSize, readPageOf, sizeParam } from "./paging";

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

describe("readPageOf", () => {
  /** Answers a range the way PostgREST does: 416 when it starts past the last row, no rows when it starts right after. */
  const table = (total: number) => {
    const rows = Array.from({ length: total }, (_, i) => i);
    return async (from: number, to: number) =>
      from > total
        ? { data: null, count: null, error: { code: "PGRST103", message: "Requested range not satisfiable" } }
        : { data: rows.slice(from, to + 1), count: total, error: null };
  };
  it("reads the page asked for", async () => {
    expect(await readPageOf(2, 5, table(12))).toMatchObject({ data: [5, 6, 7, 8, 9], count: 12, page: 2 });
  });
  it("shows the last page for a page past the end, refused or empty", async () => {
    expect(await readPageOf(9, 5, table(12))).toMatchObject({ data: [10, 11], count: 12, page: 3 });
    // The only work of page 3 has just been decided.
    expect(await readPageOf(3, 5, table(10))).toMatchObject({ data: [5, 6, 7, 8, 9], count: 10, page: 2 });
    expect(await readPageOf(2, 5, table(5))).toMatchObject({ data: [0, 1, 2, 3, 4], page: 1 });
  });
  it("is page 1 of an empty list", async () => {
    expect(await readPageOf(4, 5, table(0))).toMatchObject({ data: [], count: 0, page: 1 });
  });
  it("passes any other failure on", async () => {
    const error = { code: "42501", message: "permission denied" };
    expect(await readPageOf(4, 5, async () => ({ data: null, count: null, error }))).toMatchObject({ error, page: 4 });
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

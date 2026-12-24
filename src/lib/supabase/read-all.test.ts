import { describe, expect, it, vi } from "vitest";
import { PAGE_ROWS, readAll } from "./read-all";

const table = (n: number) => Array.from({ length: n }, (_, i) => i);
const pagesOf = (rows: number[]) =>
  vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }));

describe("readAll", () => {
  it("reads past the most rows one request answers", async () => {
    const page = pagesOf(table(2 * PAGE_ROWS + 5));
    expect((await readAll(page)).data).toEqual(table(2 * PAGE_ROWS + 5));
    expect(page).toHaveBeenCalledTimes(3);
  });

  it("asks once for a short list, and once more when a page is exactly full", async () => {
    const short = pagesOf(table(37));
    expect((await readAll(short)).data).toHaveLength(37);
    expect(short).toHaveBeenCalledTimes(1);
    const full = pagesOf(table(PAGE_ROWS));
    expect((await readAll(full)).data).toHaveLength(PAGE_ROWS);
    expect(full).toHaveBeenCalledTimes(2);
  });

  it("returns the error of a later page, not the rows before it", async () => {
    const error = { message: "timeout" };
    const page = async (from: number) =>
      from === 0 ? { data: table(PAGE_ROWS), error: null } : { data: null, error };
    expect(await readAll(page)).toEqual({ data: null, error });
  });
});

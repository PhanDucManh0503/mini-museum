import { describe, expect, it } from "vitest";
import { oldestFirst } from "./order";
import type { PublicArtwork } from "./schema";

const work = (code: string, day: string) => ({ code, createdAt: `2026-12-${day}T00:00:00.000Z` }) as PublicArtwork;
const codes = (works: PublicArtwork[]) => [...works].sort(oldestFirst).map((w) => w.code);

describe("oldestFirst", () => {
  it("gives a new work the last place, so the ones before keep their numbers", () => {
    const hung = [work("bbb222", "10"), work("aaa111", "12")];
    expect(codes(hung)).toEqual(["bbb222", "aaa111"]);
    expect(codes([work("ccc333", "24"), ...hung])).toEqual(["bbb222", "aaa111", "ccc333"]);
  });

  it("orders works of the same moment by code, however the database listed them", () => {
    const together = [work("ccc333", "10"), work("aaa111", "10"), work("bbb222", "10")];
    expect(codes(together)).toEqual(["aaa111", "bbb222", "ccc333"]);
    expect(codes([...together].reverse())).toEqual(["aaa111", "bbb222", "ccc333"]);
  });
});

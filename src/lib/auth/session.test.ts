import { describe, expect, it } from "vitest";
import { safeNext } from "./session";

describe("safeNext", () => {
  it("keeps paths on this site, with their query and hash", () => {
    expect(safeNext("/account")).toBe("/account");
    expect(safeNext("/gallery?q=game#top")).toBe("/gallery?q=game#top");
  });

  it("falls back for anything else", () => {
    for (const next of [null, undefined, 42, "", "account", "https://evil.com"]) {
      expect(safeNext(next)).toBe("/account");
    }
    expect(safeNext(null, "/")).toBe("/");
  });

  // The browser drops tabs and newlines and reads "\" as "/": each of these would land on evil.com.
  it("refuses addresses that lead to another site", () => {
    for (const next of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r\n/evil.com", "\\/evil.com"]) {
      expect(safeNext(next)).toBe("/account");
    }
  });

  it("refuses paths that become another site's address once resolved, and keeps ordinary ones with dots", () => {
    for (const next of ["/.//evil.com", "/x/..//evil.com", "/./\\evil.com", "/%2e//evil.com", "/a/b/../..//evil.com"]) {
      expect(safeNext(next), next).toBe("/account");
    }
    expect(safeNext("/tour/../gallery")).toBe("/gallery");
    expect(safeNext("/gallery//x")).toBe("/gallery//x");
  });
});

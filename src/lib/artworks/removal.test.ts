import { describe, expect, it } from "vitest";
import { ARTWORK_ROW_STATUSES } from "./owner-status";
import { SELF_DELETABLE, removalKind } from "./removal";

describe("removalKind", () => {
  it("lets a student delete only works no visitor has seen", () => {
    expect(ARTWORK_ROW_STATUSES.filter((s) => removalKind(s) === "delete")).toEqual([...SELF_DELETABLE]);
  });

  it("asks a teacher to take down works that have a public page", () => {
    expect(removalKind("approved")).toBe("request");
    expect(removalKind("hidden")).toBe("request");
    expect(removalKind("removed")).toBe("none");
  });
});

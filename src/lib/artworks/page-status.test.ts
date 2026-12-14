import { describe, expect, it } from "vitest";
import { isUnavailableReason, toPageStatus, UNAVAILABLE_PATH, unavailablePath } from "./page-status";

describe("a work's page status", () => {
  it("gives a page to works on display, hidden or removed, and none to the others", () => {
    expect(["approved", "hidden", "removed"].map(toPageStatus)).toEqual(["approved", "hidden", "removed"]);
    expect(["pending", "changes_requested", "rejected", "", null, undefined].map(toPageStatus)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("sends hidden and removed works to their notice, and knows no other reason", () => {
    expect([unavailablePath("hidden"), unavailablePath("removed")]).toEqual([
      `${UNAVAILABLE_PATH}/hidden`,
      `${UNAVAILABLE_PATH}/removed`,
    ]);
    expect(["hidden", "removed", "approved", "pending", "x"].map(isUnavailableReason)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});

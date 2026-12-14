import { describe, expect, it } from "vitest";
import { canEdit, isReplacementPath, replacementPath, resubmits, waitsForReview } from "./editing";
import { ARTWORK_ROW_STATUSES } from "./owner-status";

describe("which works a student may edit", () => {
  it("those waiting for review, asked to change, or on show", () => {
    expect(ARTWORK_ROW_STATUSES.filter(canEdit)).toEqual(["pending", "changes_requested", "approved"]);
  });

  it("sends a work asked to change back to review, and leaves a waiting one in its place", () => {
    expect(resubmits("changes_requested")).toBe(true);
    expect(resubmits("pending")).toBe(false);
    expect(resubmits("approved")).toBe(false);
  });

  it("keeps a work on show as it is: its edit waits for an admin", () => {
    expect(waitsForReview("approved")).toBe(true);
    expect(waitsForReview("pending")).toBe(false);
    expect(waitsForReview("changes_requested")).toBe(false);
  });
});

describe("replacement pictures", () => {
  it("get a new name next to the original, never the original's", () => {
    const path = replacementPath("u1", "a1", "image/png", "abc123def456");
    expect(path).toBe("u1/a1/original-abc123def456.png");
    expect(isReplacementPath(path, "u1", "a1", "image/png")).toBe(true);
  });

  it("refuse paths the server did not make for this work and type", () => {
    const path = replacementPath("u1", "a1", "image/png", "abc123def456");
    expect(isReplacementPath(path, "u1", "a1", "image/jpeg")).toBe(false);
    expect(isReplacementPath(path, "u2", "a1", "image/png")).toBe(false);
    expect(isReplacementPath("u1/a1/original.png", "u1", "a1", "image/png")).toBe(false);
    expect(isReplacementPath("u1/a1/original-abc123def456.png/x", "u1", "a1", "image/png")).toBe(false);
    expect(isReplacementPath("u1/a1/original-ABC123DEF456.png", "u1", "a1", "image/png")).toBe(false);
  });
});

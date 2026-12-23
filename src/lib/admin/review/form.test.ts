import { describe, expect, it } from "vitest";
import { isAdmin } from "@/lib/admin/access";
import { REVIEW_NOTE_MAX, reviewSchema } from "./form";

const artworkId = "10000000-0000-4000-8000-000000000001";
const seen = "2026-12-20T08:00:00.123456+00:00";

describe("reviewSchema", () => {
  it("approves without a note, and drops an empty one", () => {
    expect(reviewSchema.parse({ artworkId, seen, decision: "approve", note: "  " })).toEqual({
      artworkId,
      seen,
      decision: "approve",
      note: undefined,
    });
  });

  it.each(["request_changes", "reject"])("needs a note to %s", (decision) => {
    const result = reviewSchema.safeParse({ artworkId, seen, decision, note: "   " });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["note"]);
    expect(reviewSchema.parse({ artworkId, seen, decision, note: " Chụp lại cho rõ nhé " }).note).toBe("Chụp lại cho rõ nhé");
  });

  it("needs to know which copy of the work the admin looked at", () => {
    expect(reviewSchema.safeParse({ artworkId, decision: "approve" }).success).toBe(false);
    expect(reviewSchema.safeParse({ artworkId, seen: "", decision: "approve" }).success).toBe(false);
  });

  it("refuses an unknown decision, a bad id and a long note", () => {
    expect(reviewSchema.safeParse({ artworkId, seen, decision: "delete" }).success).toBe(false);
    expect(reviewSchema.safeParse({ artworkId: "abc", decision: "approve" }).success).toBe(false);
    const long = "a".repeat(REVIEW_NOTE_MAX + 1);
    expect(reviewSchema.safeParse({ artworkId, seen, decision: "reject", note: long }).success).toBe(false);
  });
});

describe("isAdmin", () => {
  it("lets in active admins and super admins only", () => {
    expect(isAdmin({ role: "admin", status: "active" })).toBe(true);
    expect(isAdmin({ role: "super_admin", status: "active" })).toBe(true);
    expect(isAdmin({ role: "student", status: "active" })).toBe(false);
    expect(isAdmin({ role: "admin", status: "locked" })).toBe(false);
    expect(isAdmin({ role: "admin", status: "pending" })).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});

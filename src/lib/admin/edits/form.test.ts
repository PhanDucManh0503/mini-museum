import { describe, expect, it } from "vitest";
import { editReviewSchema } from "./form";

const base = { artworkId: "10000000-0000-4000-8000-000000000001", submittedAt: "2026-12-14T10:00:00.123456+00:00" };

describe("editReviewSchema", () => {
  it("accepts an edit without a note", () => {
    expect(editReviewSchema.safeParse({ ...base, decision: "accept", note: "  " }).data).toEqual({
      ...base,
      decision: "accept",
      note: undefined,
    });
  });

  it("refuses an edit only with a note for the student", () => {
    expect(editReviewSchema.safeParse({ ...base, decision: "refuse" }).success).toBe(false);
    expect(editReviewSchema.safeParse({ ...base, decision: "refuse", note: " Ảnh mờ " }).data?.note).toBe("Ảnh mờ");
  });

  it("needs the edit's time as the database gives it, to name the edit", () => {
    expect(editReviewSchema.safeParse({ ...base, decision: "accept", submittedAt: "hôm qua" }).success).toBe(false);
    expect(editReviewSchema.safeParse({ ...base, decision: "accept", submittedAt: undefined }).success).toBe(false);
  });

  it("knows no other decision", () => {
    expect(editReviewSchema.safeParse({ ...base, decision: "approve" }).success).toBe(false);
  });
});

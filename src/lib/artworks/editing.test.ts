import { describe, expect, it } from "vitest";
import {
  UPLOAD_TOKEN,
  canEdit,
  changesExtras,
  parseExtras,
  replacementPath,
  resubmits,
  stagedProcessPath,
  stagedVoicePath,
  waitsForReview,
} from "./editing";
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
    expect(replacementPath("u1", "a1", "image/png", "abc123def456")).toBe("u1/a1/original-abc123def456.png");
  });

  it("are named only from a token the server made: lowercase letters and digits, 12 of them", () => {
    expect(UPLOAD_TOKEN.test("abc123def456")).toBe(true);
    expect(UPLOAD_TOKEN.test("ABC123DEF456")).toBe(false);
    expect(UPLOAD_TOKEN.test("abc123def456/x")).toBe(false);
    expect(UPLOAD_TOKEN.test("../../other1")).toBe(false);
  });
});

describe("what an edit does to the process photos and the recording", () => {
  it("keeps them when the fields are left out", () => {
    expect(parseExtras({ title: "x" })).toEqual({});
    expect(changesExtras({})).toBe(false);
  });

  it("replaces or removes them", () => {
    expect(parseExtras({ processSteps: "3", voice: "audio/mp4" })).toEqual({ processSteps: 3, voice: "audio/mp4" });
    expect(parseExtras({ processSteps: "0", voice: "remove" })).toEqual({ processSteps: 0, voice: "remove" });
    expect(changesExtras({ processSteps: 0 })).toBe(true);
  });

  it("refuses anything else", () => {
    expect(parseExtras({ processSteps: "6" })).toBeNull();
    expect(parseExtras({ processSteps: "" })).toBeNull();
    expect(parseExtras({ voice: "audio/wav" })).toBeNull();
  });

  it("stages new files under names nothing reads, next to the work's", () => {
    expect(stagedProcessPath("u1", "a1", "abc123def456", 2)).toBe("u1/a1/process-2-abc123def456.jpg");
    expect(stagedVoicePath("u1", "a1", "abc123def456", "audio/webm")).toBe("u1/a1/voice-abc123def456.webm");
  });
});

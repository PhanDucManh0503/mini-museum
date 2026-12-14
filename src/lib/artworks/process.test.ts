import { describe, expect, it } from "vitest";
import {
  allProcessPaths,
  MAX_PROCESS_STEPS,
  processPath,
  processPaths,
  processStepsSchema,
  publicProcessPath,
  publicProcessPaths,
  sameShape,
} from "./process";

describe("drawing-process photos (QV.4)", () => {
  it("keeps each photo next to the work's own picture", () => {
    expect(processPath("u1", "w1", 2)).toBe("u1/w1/process-2.jpg");
    expect(allProcessPaths("u1", "w1")).toHaveLength(MAX_PROCESS_STEPS);
    expect(allProcessPaths("u1", "w1")[0]).toBe("u1/w1/process-1.jpg");
    // Found from the picture's folder: a replaced picture keeps the folder, a catalog work has no account.
    expect(processPaths("u1/w1/original-abc.jpg", 2)).toEqual(["u1/w1/process-1.jpg", "u1/w1/process-2.jpg"]);
    expect(processPaths("catalog/abc123/original.jpg", 1)).toEqual(["catalog/abc123/process-1.jpg"]);
  });

  it("finds the public copies in the display picture's version folder", () => {
    expect(publicProcessPath("abc123", 2, 1)).toBe("abc123/v2/process-1.webp");
    expect(publicProcessPaths("abc123/v2/display.webp", 2)).toEqual([
      "abc123/v2/process-1.webp",
      "abc123/v2/process-2.webp",
    ]);
    expect(publicProcessPaths("abc123/v2/display.webp", 0)).toEqual([]);
  });

  it("takes 0 to 5 photos", () => {
    expect(processStepsSchema.parse("3")).toBe(3);
    expect(processStepsSchema.safeParse("6").success).toBe(false);
    expect(processStepsSchema.safeParse("-1").success).toBe(false);
    expect(processStepsSchema.safeParse("1.5").success).toBe(false);
  });

  it("checks an aligned photo has the finished picture's shape", () => {
    expect(sameShape({ width: 2000, height: 1500 }, { width: 2000, height: 1500 })).toBe(true);
    expect(sameShape({ width: 1999, height: 1500 }, { width: 2000, height: 1500 })).toBe(true);
    expect(sameShape({ width: 1500, height: 2000 }, { width: 2000, height: 1500 })).toBe(false);
  });
});

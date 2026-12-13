import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DISPLAY_SIDE } from "@/lib/admin/pictures/images";
import {
  MAX_PROCESS_PHOTOS,
  PROCESS_SIDE,
  isProcessPath,
  processCountSchema,
  processFrameSize,
  processPath,
  publicProcessPath,
} from "./process";

describe("processFrameSize", () => {
  it("shrinks the longest side to PROCESS_SIDE and keeps the shape", () => {
    expect(processFrameSize(3000, 2000)).toEqual({ width: 2000, height: 1333 });
    expect(processFrameSize(1500, 3000)).toEqual({ width: 1000, height: 2000 });
  });

  it("never enlarges a small picture", () => {
    expect(processFrameSize(1488, 1100)).toEqual({ width: 1488, height: 1100 });
  });

  it("matches the public picture's size, so the frames line up with it", () => {
    expect(PROCESS_SIDE).toBe(DISPLAY_SIDE);
  });
});

describe("processPath", () => {
  const owner = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const work = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

  it("accepts only paths made for this work", () => {
    const path = processPath(owner, work, 2, "abcdefghij12");
    expect(isProcessPath(path, owner, work)).toBe(true);
    expect(isProcessPath(path, owner, "another-work")).toBe(false);
    expect(isProcessPath(`${owner}/${work}/original.jpg`, owner, work)).toBe(false);
    expect(isProcessPath(`${owner}/${work}/process-2-short.jpg`, owner, work)).toBe(false);
    expect(isProcessPath(`${owner}/${work}/../x/process-2-abcdefghij12.jpg`, owner, work)).toBe(false);
  });
});

describe("publicProcessPath", () => {
  it("puts the step next to the picture of the same version", () => {
    expect(publicProcessPath("abc123/v2/display.webp", 3)).toBe("abc123/v2/process-3.webp");
  });
});

describe("supabase/schema.sql", () => {
  it("allows as many process photos as the form", () => {
    const sql = readFileSync("supabase/schema.sql", "utf8");
    const limit = /process_paths text\[\]\s+check \(cardinality\(process_paths\) between 1 and (\d+)\)/.exec(sql);
    expect(Number(limit?.[1])).toBe(MAX_PROCESS_PHOTOS);
  });
});

describe("processCountSchema", () => {
  it("takes 0 to MAX_PROCESS_PHOTOS", () => {
    expect(processCountSchema.parse("0")).toBe(0);
    expect(processCountSchema.parse(String(MAX_PROCESS_PHOTOS))).toBe(MAX_PROCESS_PHOTOS);
    expect(processCountSchema.safeParse(String(MAX_PROCESS_PHOTOS + 1)).success).toBe(false);
    expect(processCountSchema.safeParse("-1").success).toBe(false);
  });
});

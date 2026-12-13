import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARTWORK_ROW_STATUSES, OWNER_STATUS, isArtworkRowStatus } from "./owner-status";

describe("artwork row statuses", () => {
  it("match the check on artworks.status in supabase/schema.sql", () => {
    const sql = readFileSync("supabase/schema.sql", "utf8");
    const check = sql.match(/check \(status in \(('pending', 'changes_requested'[^)]*)\)\)/);
    expect(check).not.toBeNull();
    const inSql = [...check![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect(inSql).toEqual([...ARTWORK_ROW_STATUSES]);
  });

  it("each have words for the student", () => {
    for (const s of ARTWORK_ROW_STATUSES) expect(OWNER_STATUS[s].label).not.toBe("");
    expect(isArtworkRowStatus("approved")).toBe(true);
    expect(isArtworkRowStatus("deleted")).toBe(false);
  });
});

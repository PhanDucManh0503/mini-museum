import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REPORT_REASONS, isReportReason } from "./reasons";

describe("report reasons", () => {
  it("match the check on reports.reason in supabase/schema.sql", () => {
    const sql = readFileSync("supabase/schema.sql", "utf8");
    const check = sql.match(/reason text not null check \(reason in \(([^)]*)\)\)/);
    expect(check).not.toBeNull();
    const inSql = [...check![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect(inSql).toEqual(REPORT_REASONS.map((r) => r.id));
  });

  it("accept only the listed ids", () => {
    expect(isReportReason("bullying")).toBe(true);
    expect(isReportReason("spam")).toBe(false);
    expect(isReportReason(undefined)).toBe(false);
  });
});

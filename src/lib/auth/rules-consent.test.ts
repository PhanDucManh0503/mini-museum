import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RULES_CHANGES, RULES_VERSION } from "./rules";
import { needsRulesConsent, rulesAcceptPath } from "./rules-consent";

const student = { role: "student", status: "active", rulesVersion: RULES_VERSION } as const;

describe("asking again when the rules change", () => {
  it("asks a student who accepted an earlier version, whatever their account's status", () => {
    expect(needsRulesConsent(student)).toBe(false);
    for (const status of ["active", "pending", "locked"] as const) {
      expect(needsRulesConsent({ ...student, status, rulesVersion: "2026-12-12-draft" })).toBe(true);
    }
  });

  it("does not ask admins, nor anyone without a profile", () => {
    for (const role of ["admin", "super_admin"] as const) {
      expect(needsRulesConsent({ ...student, role, rulesVersion: "2026-12-12-draft" })).toBe(false);
    }
    expect(needsRulesConsent(null)).toBe(false);
  });

  it("asks a locked admin, who uses the site as a student", () => {
    expect(needsRulesConsent({ role: "admin", status: "locked", rulesVersion: "old" })).toBe(true);
  });

  it("comes back to the page that asked", () => {
    expect(rulesAcceptPath("/account/artworks/new")).toBe("/rules/accept?next=%2Faccount%2Fartworks%2Fnew");
  });

  it("has a version accept_rules() takes, and says what it changed", () => {
    const sql = readFileSync(path.join(import.meta.dirname, "../../../supabase/schema.sql"), "utf8");
    const pattern = /accept_rules\.version !~ '([^']+)'/.exec(sql)?.[1];
    expect(pattern).toBeDefined();
    expect(RULES_VERSION).toMatch(new RegExp(pattern!));
    expect(RULES_VERSION.length).toBeLessThanOrEqual(40);
    expect(RULES_CHANGES.length).toBeGreaterThan(0);
  });
});

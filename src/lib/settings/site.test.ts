import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, noticeText, readSettingsRow } from "./site";

const row = {
  accepting: false,
  notice: "Nghỉ Tết.",
  notice_en: null,
  submissions_per_day: 3,
  ai_budget_usd: "2.50",
  updated_at: "2026-12-20T03:00:00+00:00",
};

describe("DEFAULT_SETTINGS", () => {
  it("are the defaults supabase/schema.sql gives the settings row", () => {
    const sql = readFileSync("supabase/schema.sql", "utf8");
    const table = sql.slice(sql.indexOf("create table if not exists public.site_settings"));
    const def = (column: string) => new RegExp(`\\n  ${column} [^\\n]* default ([a-z0-9.]+)`).exec(table)?.[1];
    expect({
      accepting: def("accepting") === "true",
      submissionsPerDay: Number(def("submissions_per_day")),
      aiBudgetUsd: Number(def("ai_budget_usd")),
    }).toEqual(DEFAULT_SETTINGS);
  });
});

describe("readSettingsRow", () => {
  it("reads the row, the budget even when sent as text", () => {
    expect(readSettingsRow(row)).toEqual({
      settings: { accepting: false, notice: "Nghỉ Tết.", submissionsPerDay: 3, aiBudgetUsd: 2.5 },
      updatedAt: "2026-12-20T03:00:00+00:00",
    });
  });

  it("answers null for no row or one that does not fit", () => {
    expect(readSettingsRow(null)).toBeNull();
    expect(readSettingsRow({ ...row, submissions_per_day: 0 })).toBeNull();
    expect(readSettingsRow({ ...row, accepting: "yes" })).toBeNull();
  });
});

describe("noticeText", () => {
  it("gives the notice in both languages, the Vietnamese one when there is no English one", () => {
    expect(noticeText({ ...DEFAULT_SETTINGS, notice: "Nghỉ Tết.", noticeEn: "Closed for Tết." })).toEqual({
      vi: "Nghỉ Tết.",
      en: "Closed for Tết.",
    });
    expect(noticeText({ ...DEFAULT_SETTINGS, notice: "Nghỉ Tết." })).toEqual({ vi: "Nghỉ Tết.", en: "Nghỉ Tết." });
    expect(noticeText(DEFAULT_SETTINGS)).toBeUndefined();
  });
});

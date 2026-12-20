import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, NOTICE_MAX } from "@/lib/settings/site";
import { draftKey, fromDraft, readSettingsForm, toDraft, type SettingsDraft } from "./form";

const draft: SettingsDraft = {
  accepting: false,
  notice: "  Nghỉ Tết, mùng 6 mở lại.  ",
  noticeEn: "",
  submissionsPerDay: "5",
  aiBudgetUsd: "7.5",
};

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const filled = {
  accepting: "on",
  notice: "",
  notice_en: "",
  submissions_per_day: "10",
  ai_budget_usd: "5",
  base: "2026-12-20T01:00:00+00:00",
};

describe("the settings as the page edits them", () => {
  it("starts from the saved settings and gives them back unchanged", () => {
    const settings = { ...DEFAULT_SETTINGS, notice: "Chào", noticeEn: "Hello" };
    expect(toDraft(settings)).toEqual({
      accepting: true,
      notice: "Chào",
      noticeEn: "Hello",
      submissionsPerDay: "10",
      aiBudgetUsd: "5",
    });
    expect(fromDraft(toDraft(settings))).toEqual({ settings });
  });

  it("trims the texts, leaves out an empty notice and reads the numbers", () => {
    expect(fromDraft(draft)).toEqual({
      settings: { accepting: false, notice: "Nghỉ Tết, mùng 6 mở lại.", submissionsPerDay: 5, aiBudgetUsd: 7.5 },
    });
  });

  it("refuses numbers out of range or not whole, and a budget in fractions of a cent", () => {
    const problem = (change: Partial<SettingsDraft>) => "error" in fromDraft({ ...draft, ...change });
    for (const n of ["0", "101", "2.5", "", "-1", "1e1"]) expect(problem({ submissionsPerDay: n })).toBe(true);
    for (const n of ["1", "100"]) expect(problem({ submissionsPerDay: n })).toBe(false);
    for (const n of ["100.01", "1.234", "", "-1", "abc"]) expect(problem({ aiBudgetUsd: n })).toBe(true);
    for (const n of ["0", "0.01", "100", "12.50"]) expect(problem({ aiBudgetUsd: n })).toBe(false);
  });

  it("refuses a notice too long, and an English notice without a Vietnamese one", () => {
    expect(fromDraft({ ...draft, notice: "a".repeat(NOTICE_MAX) })).toHaveProperty("settings");
    expect(fromDraft({ ...draft, notice: "a".repeat(NOTICE_MAX + 1) })).toEqual({
      error: `Lời báo dài quá ${NOTICE_MAX} ký tự.`,
    });
    expect(fromDraft({ ...draft, notice: " ", noticeEn: "Closed" })).toEqual({
      error: "Có lời báo tiếng Anh thì cần cả tiếng Việt.",
    });
  });

  it("knows a change from the same settings typed differently", () => {
    const saved = draftKey(toDraft({ ...DEFAULT_SETTINGS, notice: "Chào" }));
    expect(draftKey({ ...toDraft({ ...DEFAULT_SETTINGS, notice: "Chào" }), notice: " Chào ", aiBudgetUsd: "5.00" }))
      .toBe(saved);
    expect(draftKey({ ...toDraft(DEFAULT_SETTINGS), notice: "Chào", accepting: false })).not.toBe(saved);
    const defaults = toDraft(DEFAULT_SETTINGS);
    expect(draftKey({ ...defaults, submissionsPerDay: "" })).not.toBe(draftKey(defaults));
  });
});

describe("reading the save form", () => {
  it("reads the fields and the base, an unticked box as not accepting", () => {
    expect(readSettingsForm(form(filled))).toEqual({ settings: DEFAULT_SETTINGS, base: filled.base });
    const { accepting, ...closed } = filled;
    void accepting;
    expect(readSettingsForm(form({ ...closed, notice: "Tạm nghỉ" }))).toEqual({
      settings: { ...DEFAULT_SETTINGS, accepting: false, notice: "Tạm nghỉ" },
      base: filled.base,
    });
  });

  it("refuses a form without a field or a base, and gives the first problem", () => {
    const { notice_en, ...partial } = filled;
    void notice_en;
    const unread = { error: "Không đọc được cài đặt, tải lại trang rồi thử lại." };
    expect(readSettingsForm(form(partial))).toEqual(unread);
    expect(readSettingsForm(form({ ...filled, base: "" }))).toEqual(unread);
    expect(readSettingsForm(form({ ...filled, submissions_per_day: "0" }))).toEqual({
      error: "Số tranh mỗi ngày là số nguyên từ 1 đến 100.",
    });
  });
});

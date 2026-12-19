import { describe, expect, it } from "vitest";
import { dayBounds, parseHistoryQuery, toEntry } from "./read";

const ADMIN = "00000000-0000-4000-8000-0000000000aa";

describe("the history's filters", () => {
  it("keep what is valid", () => {
    expect(parseHistoryQuery({ nhom: "tai-khoan", nguoi: ADMIN.toUpperCase(), tu: "2026-12-01", den: "2026-12-19" }))
      .toEqual({ group: "tai-khoan", actor: ADMIN, from: "2026-12-01", to: "2026-12-19" });
  });

  it("drop what is not, and swap days in the wrong order", () => {
    expect(parseHistoryQuery({ nhom: "x", nguoi: "abc", tu: "19/12/2026", den: ["2026-12-31", "x"] })).toEqual({
      group: null,
      actor: null,
      from: null,
      to: "2026-12-31",
    });
    expect(parseHistoryQuery({ tu: "2026-12-19", den: "2026-12-01" })).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-19",
    });
    expect(parseHistoryQuery({})).toEqual({ group: null, actor: null, from: null, to: null });
  });

  it("count days in Vietnam time", () => {
    expect(dayBounds("2026-12-19")).toEqual({ start: "2026-12-18T17:00:00.000Z", end: "2026-12-19T17:00:00.000Z" });
    expect(dayBounds("2026-12-31").end).toBe("2026-12-31T17:00:00.000Z");
  });
});

describe("a line of the history", () => {
  const row = {
    id: 7,
    at: "2026-12-19T03:00:00+00:00",
    action: "lock_account",
    note: "Đăng tranh của bạn khác",
    actor_id: ADMIN,
    actor: { display_name: "Cô Lan", public_code: "teach1" },
    account: { display_name: "Bạn Một", public_code: "stud01" },
    artwork: null,
  };

  it("names the action, who did it and to what", () => {
    expect(toEntry(row)).toEqual({
      id: 7,
      at: "2026-12-19T03:00:00+00:00",
      action: "lock_account",
      label: "Khoá tài khoản",
      actor: { id: ADMIN, name: "Cô Lan" },
      work: null,
      account: { name: "Bạn Một", code: "stud01" },
      note: "Đăng tranh của bạn khác",
    });
  });

  it("has no one when the account that did it is gone, and keeps the work", () => {
    const entry = toEntry({
      ...row,
      action: "approve",
      note: null,
      actor_id: null,
      actor: null,
      account: null,
      artwork: { code: "abc123", title: "Hoa sen" },
    });
    expect(entry).toMatchObject({ label: "Duyệt tranh", actor: null, work: { code: "abc123", title: "Hoa sen" } });
  });

  it("is left out when the row does not fit", () => {
    expect(toEntry({ ...row, id: "7" })).toBeNull();
  });
});

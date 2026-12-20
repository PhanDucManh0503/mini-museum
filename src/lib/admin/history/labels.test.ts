import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ACTION_GROUPS, ACTIONS, actionLabel, groupActions, noteText } from "./labels";

/** The actions audit_log allows, as supabase/schema.sql lists them. */
function schemaActions(): string[] {
  const sql = readFileSync(path.join(import.meta.dirname, "../../../../supabase/schema.sql"), "utf8");
  const list = /add constraint audit_log_action_check check \(action in \(([^)]*)\)\)/.exec(sql);
  if (!list) throw new Error("audit_log_action_check not found in schema.sql");
  return [...list[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
}

describe("the names of audit_log's actions", () => {
  it("cover every action the database allows, and only those", () => {
    expect([...ACTIONS].sort()).toEqual(schemaActions().sort());
  });

  it("put each action in one group", () => {
    const all = ACTION_GROUPS.flatMap((g) => groupActions(g.id));
    expect(new Set(all).size).toBe(all.length);
    expect(groupActions("tai-khoan")).toContain("lock_account");
  });

  it("show an action this page does not know yet by its code", () => {
    expect(actionLabel("approve")).toBe("Duyệt tranh");
    expect(actionLabel("new_thing")).toBe("new_thing");
  });

  it("say what a role change did", () => {
    expect(noteText("set_role", "admin")).toBe("Cấp quyền admin");
    expect(noteText("set_role", "student")).toBe("Thu quyền admin");
    expect(noteText("lock_account", "Đăng tranh của bạn khác")).toBe("Đăng tranh của bạn khác");
    expect(noteText("approve", null)).toBeNull();
  });

  it("give the version of the rules a student accepted", () => {
    expect(noteText("accept_rules", "2026-12-20")).toBe("Quy định phiên bản 2026-12-20");
  });

  it("name in words every setting a settings change logs", () => {
    const sql = readFileSync(path.join(import.meta.dirname, "../../../../supabase/schema.sql"), "utf8");
    const logged = [...sql.matchAll(/array_append\(changed, '([a-z_]+)'\)/g)].map((m) => m[1]);
    expect(logged).toHaveLength(5);
    expect(noteText("save_settings", logged.join(","))).toBe(
      "nhận tranh, lời báo, lời báo tiếng Anh, số tranh mỗi ngày, ngân sách AI",
    );
  });
});

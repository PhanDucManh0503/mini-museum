import { describe, expect, it } from "vitest";
import { LOCK_NOTE_MAX, readAccountOp } from "./form";

const accountId = "10000000-0000-4000-8000-00000000000b";

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

describe("readAccountOp", () => {
  it("reads each operation with what it needs", () => {
    expect(readAccountOp(form({ op: "confirm", accountId }))).toEqual({ op: { op: "confirm", accountId } });
    expect(readAccountOp(form({ op: "lock", accountId, note: "  Đăng tranh của bạn khác " }))).toEqual({
      op: { op: "lock", accountId, note: "Đăng tranh của bạn khác" },
    });
    expect(readAccountOp(form({ op: "rename", accountId, name: "  Minh   Anh " }))).toEqual({
      op: { op: "rename", accountId, name: "Minh Anh" },
    });
    expect(readAccountOp(form({ op: "delete", accountId, confirmName: " Minh Anh " }))).toEqual({
      op: { op: "delete", accountId, confirmName: "Minh Anh" },
    });
  });

  it("asks for a reason to lock, within the length the student's page shows", () => {
    expect(readAccountOp(form({ op: "lock", accountId, note: " " }))).toEqual({
      error: "Ghi lý do khoá: học sinh sẽ thấy lý do này.",
    });
    expect(readAccountOp(form({ op: "lock", accountId, note: "a".repeat(LOCK_NOTE_MAX + 1) }))).toHaveProperty("error");
  });

  it("checks a new name like the student's own form: no contact details, 2 to 40 characters", () => {
    expect(readAccountOp(form({ op: "rename", accountId, name: "Gọi 0912 345 678" }))).toEqual({
      error: "Tên hiển thị: Không ghi số điện thoại.",
    });
    expect(readAccountOp(form({ op: "rename", accountId, name: "A" }))).toHaveProperty("error");
  });

  it("sends a stale or edited page back to be reloaded", () => {
    expect(readAccountOp(form({ op: "drop_table", accountId }))).toEqual({ error: "Tải lại trang rồi thử lại." });
    expect(readAccountOp(form({ op: "confirm", accountId: "x" }))).toEqual({ error: "Tải lại trang rồi thử lại." });
  });

  it("reads the name and bio the page showed with a decision on them, and asks to reload without them", () => {
    const seen = JSON.stringify({ name: "Minh Anh", bio: null });
    expect(readAccountOp(form({ op: "accept_profile", accountId, seen }))).toEqual({
      op: { op: "accept_profile", accountId, seen: { name: "Minh Anh", bio: null } },
    });
    const bads: Record<string, string>[] = [{}, { seen: "not json" }, { seen: JSON.stringify({ name: 1 }) }];
    for (const bad of bads) {
      expect(readAccountOp(form({ op: "reject_profile", accountId, ...bad }))).toEqual({
        error: "Tải lại trang rồi thử lại.",
      });
    }
  });
});

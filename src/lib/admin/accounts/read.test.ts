import { describe, expect, it } from "vitest";
import { accountsInView, parseAccountView, viewCounts, type Account } from "./read";

function account(name: string, overrides: Partial<Account> = {}): Account {
  return {
    id: name,
    publicCode: "abc123",
    displayName: name,
    role: "student",
    status: "active",
    statusNote: null,
    avatar: null,
    bio: null,
    pendingDisplayName: null,
    pendingBio: null,
    createdAt: "2026-12-10T00:00:00Z",
    email: null,
    googleName: null,
    works: 0,
    canManage: true,
    canSetRole: false,
    wantsAdmin: false,
    ...overrides,
  };
}

// Newest first, as admin_list_accounts() returns them.
const all = [
  account("new pending", { status: "pending", createdAt: "2026-12-12T00:00:00Z" }),
  account("renaming", { pendingDisplayName: "Tên mới", createdAt: "2026-12-11T12:00:00Z" }),
  account("old pending", { status: "pending", createdAt: "2026-12-11T00:00:00Z" }),
  account("new teacher", { status: "pending", wantsAdmin: true, createdAt: "2026-12-10T18:00:00Z" }),
  account("removing bio", { pendingBio: "", createdAt: "2026-12-10T12:00:00Z" }),
  account("locked", { status: "locked" }),
  account("teacher", { role: "admin" }),
  account("head", { role: "super_admin" }),
];
const names = (list: Account[]) => list.map((a) => a.displayName);

describe("accountsInView", () => {
  it("lists accounts waiting for a teacher oldest first", () => {
    expect(names(accountsInView(all, "cho-xac-nhan"))).toEqual(["old pending", "new pending"]);
    // Teachers who asked for admin rights wait apart: only the super admin answers them (P3.12).
    expect(names(accountsInView(all, "xin-quyen"))).toEqual(["new teacher"]);
    // An empty pending bio is a change too: the student asked to remove theirs.
    expect(names(accountsInView(all, "cho-duyet-ho-so"))).toEqual(["removing bio", "renaming"]);
  });

  it("lists locked accounts, admins, and everyone", () => {
    expect(names(accountsInView(all, "dang-khoa"))).toEqual(["locked"]);
    expect(names(accountsInView(all, "admin"))).toEqual(["teacher", "head"]);
    expect(accountsInView(all, "tat-ca")).toHaveLength(all.length);
  });

  it("counts every tab", () => {
    expect(viewCounts(all)).toEqual({
      "cho-xac-nhan": 2,
      "xin-quyen": 1,
      "cho-duyet-ho-so": 2,
      "dang-khoa": 1,
      admin: 2,
      "tat-ca": 8,
    });
  });
});

describe("parseAccountView", () => {
  it("opens on the accounts waiting for confirmation unless told otherwise", () => {
    expect(parseAccountView("admin")).toBe("admin");
    expect(parseAccountView(undefined)).toBe("cho-xac-nhan");
    expect(parseAccountView(["admin"])).toBe("cho-xac-nhan");
  });
});

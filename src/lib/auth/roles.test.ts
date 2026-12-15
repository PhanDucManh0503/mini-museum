import { describe, expect, it } from "vitest";
import { homeFor, isAdmin } from "./roles";

describe("isAdmin", () => {
  it("is true only for an active admin or super_admin", () => {
    expect(isAdmin({ role: "admin", status: "active" })).toBe(true);
    expect(isAdmin({ role: "super_admin", status: "active" })).toBe(true);
    expect(isAdmin({ role: "admin", status: "locked" })).toBe(false);
    expect(isAdmin({ role: "admin", status: "pending" })).toBe(false);
    expect(isAdmin({ role: "student", status: "active" })).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});

describe("homeFor", () => {
  it("lands admins on the admin home and everyone else on their own page", () => {
    expect(homeFor({ role: "admin", status: "active" })).toBe("/admin");
    expect(homeFor({ role: "super_admin", status: "active" })).toBe("/admin");
    expect(homeFor({ role: "admin", status: "locked" })).toBe("/account");
    expect(homeFor({ role: "student", status: "active" })).toBe("/account");
    expect(homeFor(null)).toBe("/account");
  });
});

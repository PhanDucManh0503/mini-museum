import { describe, expect, it } from "vitest";
import { homeFor, isAdmin, landingFor, waitsForAdmin } from "./roles";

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

describe("waitsForAdmin", () => {
  it("is true only for a new account that asked for admin rights (P3.12)", () => {
    expect(waitsForAdmin({ role: "student", status: "pending", wantsAdmin: true })).toBe(true);
    expect(waitsForAdmin({ role: "student", status: "pending", wantsAdmin: false })).toBe(false);
    // Granted: an admin now. Turned down: wantsAdmin is cleared, a student waiting like any other.
    expect(waitsForAdmin({ role: "admin", status: "active", wantsAdmin: false })).toBe(false);
    expect(waitsForAdmin({ role: "student", status: "locked", wantsAdmin: true })).toBe(false);
    expect(waitsForAdmin(null)).toBe(false);
  });
});

describe("landingFor", () => {
  const admin = { role: "admin", status: "active" } as const;
  const student = { role: "student", status: "pending" } as const;

  it("goes to the page that asked, or home when none did", () => {
    expect(landingFor(student, "/account/artworks/new")).toBe("/account/artworks/new");
    expect(landingFor(admin, "/admin/review")).toBe("/admin/review");
    expect(landingFor(admin, "")).toBe("/admin");
    expect(landingFor(student, "")).toBe("/account");
  });

  it("sends someone without admin rights home instead of to an admin page they would not find", () => {
    expect(landingFor(student, "/admin")).toBe("/account");
    expect(landingFor(student, "/admin/review?x=1")).toBe("/account");
    expect(landingFor(null, "/admin#queue")).toBe("/account");
    // Only the admin area: a page that merely starts with the same letters is kept.
    expect(landingFor(student, "/administration")).toBe("/administration");
  });
});

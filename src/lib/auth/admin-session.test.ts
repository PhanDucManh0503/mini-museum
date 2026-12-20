import { describe, expect, it } from "vitest";
import {
  ADMIN_IDLE_MS,
  ADMIN_MAX_MS,
  adminPathOf,
  adminSessionEnd,
  expiredLogin,
  lastSeen,
  seenCookie,
  sessionIdOf,
  signedInAt,
} from "./admin-session";

const now = Date.UTC(2026, 11, 20, 12);

describe("when an admin signed in", () => {
  it("is the latest amr time, in milliseconds", () => {
    const claims = {
      amr: [
        { method: "oauth", timestamp: 1_700_000_000 },
        { method: "totp", timestamp: 1_700_000_500 },
      ],
    };
    expect(signedInAt(claims)).toBe(1_700_000_500_000);
  });
  it("is unknown when the token does not say", () => {
    for (const claims of [null, {}, { amr: ["oauth"] }, { amr: [{ method: "oauth" }] }, { amr: "x" }]) {
      expect(signedInAt(claims)).toBeNull();
    }
  });
});

describe("the last use", () => {
  const id = "9c5b1a2e-4f7d-4c1b-a3e2-0f1e2d3c4b5a";
  it("reads the time this session left", () => {
    expect(sessionIdOf({ session_id: id })).toBe(id);
    expect(lastSeen(seenCookie(id, now), id)).toBe(now);
  });
  it("ignores another session's time, so a new sign-in on the same browser starts afresh", () => {
    expect(lastSeen(seenCookie("an-earlier-session", now - 5 * ADMIN_IDLE_MS), id)).toBeNull();
  });
  it("reads nothing from garbage", () => {
    for (const cookie of [undefined, "", "abc", `${id}.`, `${id}.-5`, `${id}.1.5`, String(now)]) {
      expect(lastSeen(cookie, id)).toBeNull();
    }
    expect(sessionIdOf({ session_id: "bad id!" })).toBe("");
    expect(sessionIdOf(null)).toBe("");
  });
});

describe("an admin's session", () => {
  const at = (ms: number) => now - ms;
  it("ends after 2 hours without use, not before", () => {
    expect(adminSessionEnd({ signedIn: at(3_600_000), seen: at(ADMIN_IDLE_MS), now })).toBeNull();
    expect(adminSessionEnd({ signedIn: at(3 * 3_600_000), seen: at(ADMIN_IDLE_MS + 1), now })).toBe("idle");
  });
  it("ends 8 hours after signing in, even in use", () => {
    expect(adminSessionEnd({ signedIn: at(ADMIN_MAX_MS), seen: now, now })).toBeNull();
    expect(adminSessionEnd({ signedIn: at(ADMIN_MAX_MS + 1), seen: now, now })).toBe("too_long");
  });
  it("starts counting at the first admin page, and keeps the idle limit when the sign-in time is unknown", () => {
    expect(adminSessionEnd({ signedIn: at(60_000), seen: null, now })).toBeNull();
    expect(adminSessionEnd({ signedIn: null, seen: at(ADMIN_IDLE_MS + 1), now })).toBe("idle");
    expect(adminSessionEnd({ signedIn: null, seen: null, now })).toBeNull();
  });
  it("does not hold a clock set ahead against them", () => {
    expect(adminSessionEnd({ signedIn: now + 60_000, seen: now + 60_000, now })).toBeNull();
  });
});

it("sends an expired admin to sign in, then back", () => {
  expect(expiredLogin("/admin/review")).toBe("/login?next=%2Fadmin%2Freview&error=expired");
});

it("sends an admin back to the admin page they were on, and to /admin from anywhere else", () => {
  expect(adminPathOf("https://example.org/admin/review?trang=2")).toBe("/admin/review");
  expect(adminPathOf("https://example.org/admin")).toBe("/admin");
  for (const referer of [null, "", "not a url", "https://example.org/account", "https://example.org/administrator"]) {
    expect(adminPathOf(referer)).toBe("/admin");
  }
});

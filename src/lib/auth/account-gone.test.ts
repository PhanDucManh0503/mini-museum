import { describe, expect, it } from "vitest";
import { accountGone } from "./account-gone";

describe("accountGone", () => {
  it("is true when Supabase Auth no longer knows the user", () => {
    expect(accountGone({ code: "user_not_found" })).toBe(true);
  });

  it("is true when the profile insert fails because the auth user was deleted", () => {
    expect(accountGone({ code: "23503" })).toBe(true);
  });

  it("is false for other errors and for no error", () => {
    expect(accountGone({ code: "23505" })).toBe(false);
    expect(accountGone({ code: "session_expired" })).toBe(false);
    expect(accountGone({})).toBe(false);
    expect(accountGone(null)).toBe(false);
    expect(accountGone(undefined)).toBe(false);
  });
});

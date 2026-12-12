import { describe, expect, it, vi } from "vitest";
import { isCronRequest, touchDatabase } from "./keep-alive";

describe("isCronRequest", () => {
  it("lets in only the cron's bearer secret", () => {
    expect(isCronRequest("Bearer s3cret", "s3cret")).toBe(true);
    expect(isCronRequest("Bearer wrong!", "s3cret")).toBe(false);
    expect(isCronRequest("Bearer s3cret-longer", "s3cret")).toBe(false);
    expect(isCronRequest(null, "s3cret")).toBe(false);
  });

  it("lets nobody in when no secret is set", () => {
    expect(isCronRequest("Bearer ", undefined)).toBe(false);
    expect(isCronRequest("Bearer ", "")).toBe(false);
  });
});

describe("touchDatabase", () => {
  it("runs the public profile lookup with a code no profile has", async () => {
    const rpc = vi.fn(async () => ({ error: null }));
    expect(await touchDatabase({ rpc } as never)).toBeNull();
    expect(rpc).toHaveBeenCalledWith("get_public_profile", { code: "" });
  });

  it("returns the database's error", async () => {
    const rpc = vi.fn(async () => ({ error: { message: "project paused" } }));
    expect(await touchDatabase({ rpc } as never)).toBe("project paused");
  });
});

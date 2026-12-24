import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ error: null })) }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminSupabase: () => db }));
vi.mock("@/lib/artworks/repository", () => ({
  getArtworkByCode: async (code: string) => ({ kind: code === "gone00" ? "unavailable" : "found" }),
}));

import { VIEWS_PER_HOUR } from "@/lib/limits";
import { POST } from "./route";

const open = (code: string, headers: Record<string, string> = {}) =>
  POST(
    new Request("https://museum.test/api/views", {
      method: "POST",
      body: code,
      headers: { host: "museum.test", origin: "https://museum.test", "x-forwarded-for": "203.0.113.7", ...headers },
    }),
  );

describe("POST /api/views", () => {
  beforeEach(() => vi.stubEnv("VERCEL_ENV", "production"));
  afterEach(() => {
    vi.unstubAllEnvs();
    db.rpc.mockClear();
  });

  it("counts a view of a work on show, on the live site only", async () => {
    expect((await open("abc123")).status).toBe(204);
    expect(db.rpc).toHaveBeenCalledWith("count_artwork_view", { code: "abc123" });
    await open("gone00");
    vi.stubEnv("VERCEL_ENV", "preview");
    await open("abc123");
    expect(db.rpc).toHaveBeenCalledTimes(1);
  });

  it("counts only what this site's pages send", async () => {
    await open("abc123", { origin: "https://elsewhere.test" });
    await open("abc123", { origin: "null" });
    await open("abc123", { origin: "" });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("stops counting a loop on one work, and still counts another work and another visitor", async () => {
    for (let i = 0; i < VIEWS_PER_HOUR + 5; i++) await open("loop00");
    expect(db.rpc).toHaveBeenCalledTimes(VIEWS_PER_HOUR);
    await open("other0");
    await open("loop00", { "x-forwarded-for": "203.0.113.8" });
    expect(db.rpc).toHaveBeenCalledTimes(VIEWS_PER_HOUR + 2);
  });
});

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lookups = vi.hoisted(() => ({ artworkPageStatus: vi.fn(), tourStepExists: vi.fn(), getPublicProfile: vi.fn() }));
const config = vi.hoisted(() => ({ supabase: null as { url: string; key: string } | null }));
vi.mock("@/lib/artworks/repository", () => lookups);
vi.mock("@/lib/profile/public", () => lookups);
vi.mock("@/lib/supabase/server", () => ({ supabaseConfig: () => config.supabase }));

import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config as proxyConfig, proxy } from "./proxy";

const open = (path: string) => proxy(new NextRequest(`https://museum.test${path}`));
const rewrittenTo = (response: Response) => {
  const to = response.headers.get("x-middleware-rewrite");
  return to && new URL(to).pathname;
};

describe("opening a work's link (a printed QR code)", () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("shows the page, a 404 or the notice, by the work's status", async () => {
    lookups.artworkPageStatus.mockResolvedValueOnce("approved").mockResolvedValueOnce(null).mockResolvedValueOnce("hidden");
    expect(rewrittenTo(await open("/artworks/abc123"))).toBeNull();
    expect(rewrittenTo(await open("/artworks/zzz999"))).toBe("/khong-tim-thay");
    expect(rewrittenTo(await open("/artworks/abc123"))).toBe("/khong-trung-bay/hidden");
  });

  it("leaves the page to open from its cache when the database does not answer (P1.15)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = new Error("fetch failed");
    for (const lookup of Object.values(lookups)) lookup.mockRejectedValue(down);
    for (const path of ["/artworks/abc123", "/tour/1", "/artists/abc123"]) {
      expect(rewrittenTo(await open(path)), path).toBeNull();
    }
    expect(log).toHaveBeenCalledTimes(3);
  });
});

describe("links with a full stop in them", () => {
  beforeEach(() => vi.resetAllMocks());

  it("are looked up like any other, so a stray one is a 404", async () => {
    lookups.artworkPageStatus.mockResolvedValue(null);
    lookups.tourStepExists.mockResolvedValue(false);
    lookups.getPublicProfile.mockResolvedValue(null);
    for (const path of ["/artworks/abc123.", "/artworks/abc123.png", "/tour/2.0", "/artists/abc123.x"]) {
      expect(rewrittenTo(await open(path)), path).toBe("/khong-tim-thay");
    }
  });

  it("reach the proxy whatever they end in, the admin area's too", () => {
    const runs = (url: string) => unstable_doesMiddlewareMatch({ config: proxyConfig, url });
    for (const path of ["/artworks/abc123.png", "/tour/2.png", "/artists/a.json", "/admin/themes/x.png", "/admin", "/"]) {
      expect(runs(path), path).toBe(true);
    }
    for (const path of ["/avatars/a.png", "/_next/static/a.js", "/api/artworks"]) expect(runs(path), path).toBe(false);
  });
});

describe("the sample exhibition's own files", () => {
  afterEach(() => void (config.supabase = null));

  it("answer only on a copy without a database", async () => {
    expect((await open("/artworks/abc123.webp")).status).toBe(200);
    config.supabase = { url: "https://x.supabase.co", key: "k" };
    for (const file of ["abc123.webp", "tex/abc123.webp", "share/abc123.jpg", "process/abc123-1.jpg"]) {
      expect((await open(`/artworks/${file}`)).status, file).toBe(404);
    }
  });
});

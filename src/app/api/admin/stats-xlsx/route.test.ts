import { expect, it, vi } from "vitest";
import { STATS } from "@/lib/admin/stats/fixture";
import { GET } from "./route";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/access", () => ({ currentAdmin: async () => ({ id: "admin" }) }));
vi.mock("@/lib/artworks/repository", () => ({ listArtworks: async () => [] }));
vi.mock("@/lib/supabase/server", () => ({ serverSupabase: async () => ({ rpc }) }));

it.each([
  ["?ky=7", 7],
  ["?ky=90", 90],
  ["", 30],
  ["?ky=12", 30],
])("%s: the file has the numbers of %i days, and says so in its name", async (query, days) => {
  rpc.mockResolvedValue({ data: { ...STATS, days }, error: null });
  const response = await GET(new Request(`https://example.test/api/admin/stats-xlsx${query}`));
  expect(rpc).toHaveBeenLastCalledWith("admin_stats", { days });
  expect(response.headers.get("content-disposition")).toContain(`thong-ke-${days}-ngay-2026-12-13.xlsx`);
});

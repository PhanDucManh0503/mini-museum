import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ client: null as { rpc: ReturnType<typeof vi.fn> } | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminSupabase: () => db.client }));

import { countAiCalls } from "./spend";

describe("countAiCalls", () => {
  beforeEach(() => void (db.client = { rpc: vi.fn(async () => ({ error: null })) }));
  afterEach(() => vi.restoreAllMocks());

  it("adds the call's cost to its task", async () => {
    await countAiCalls("admin-assistant", 0.002);
    expect(db.client!.rpc).toHaveBeenCalledWith("count_ai_calls", { task: "admin-assistant", cost_usd: 0.002, calls: 1 });
  });

  it("never fails the AI's answer: no key, a refused write or a lost connection", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db.client!.rpc.mockResolvedValueOnce({ error: { message: "missing function" } }).mockRejectedValueOnce(new Error("down"));
    await countAiCalls("review-check", 0.001);
    await countAiCalls("review-check", 0.001);
    expect(log).toHaveBeenCalledTimes(2);
    db.client = null;
    await countAiCalls("review-check", 0.001);
    expect(log).toHaveBeenCalledTimes(2);
  });
});

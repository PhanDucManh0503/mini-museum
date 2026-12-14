import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publicPagesChanged, SECOND_EXPIRY_MS } from "./public-pages";

// Mocks are hoisted above the imports, so what they record is made with them.
const { calls, later } = vi.hoisted(() => ({ calls: [] as string[], later: [] as (() => Promise<void>)[] }));
vi.mock("next/cache", () => ({
  updateTag: (tag: string) => void calls.push(`updateTag ${tag}`),
  revalidateTag: (tag: string, profile: unknown) => void calls.push(`revalidateTag ${tag} ${JSON.stringify(profile)}`),
}));
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => void later.push(task) }));
vi.mock("./repository", () => ({ ARTWORKS_CACHE_TAG: "artworks" }));

describe("refreshing the public pages after an admin change", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    later.length = 0;
  });
  afterEach(() => vi.useRealTimers());

  it("expires the works now, and again once renders under way have finished", async () => {
    publicPagesChanged();
    expect(calls).toEqual(["updateTag artworks"]);
    expect(later).toHaveLength(1);

    const done = later[0]();
    await vi.advanceTimersByTimeAsync(SECOND_EXPIRY_MS - 1);
    expect(calls).toEqual(["updateTag artworks"]);
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(calls).toEqual(["updateTag artworks", 'revalidateTag artworks {"expire":0}']);
  });
});

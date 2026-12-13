import { describe, expect, it, vi } from "vitest";
import { cleanAbandonedDrafts } from "./drafts";

const now = new Date("2026-12-13T12:00:00Z");

/** A secret-key client with some old drafts and their files; records every filter of the delete. */
function fakeSecret(drafts: { id: string; owner_id: string | null }[], files: Record<string, string[]>) {
  const removed: string[] = [];
  const selectFilters: unknown[][] = [];
  const deleteFilters: unknown[][] = [];
  const chain = (filters: unknown[][], result: unknown) => {
    const c: Record<string, unknown> = {};
    for (const m of ["is", "lt", "in", "limit"]) {
      c[m] = (...args: unknown[]) => {
        filters.push([m, ...args]);
        return c;
      };
    }
    c.overrideTypes = async () => result;
    c.then = (resolve: (v: unknown) => unknown) => resolve(result);
    return c;
  };
  const del = vi.fn(() => chain(deleteFilters, { error: null, count: drafts.length }));
  const client = {
    from: () => ({
      select: () => chain(selectFilters, { data: drafts, error: null }),
      delete: del,
    }),
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string) => ({ data: (files[folder] ?? []).map((name) => ({ name, id: name })), error: null }),
        remove: async (paths: string[]) => {
          removed.push(...paths.map((p) => `${bucket}/${p}`));
          return { data: [], error: null };
        },
      }),
    },
  } as unknown as Parameters<typeof cleanAbandonedDrafts>[0];
  return { client, removed, selectFilters, deleteFilters, del };
}

describe("cleanAbandonedDrafts", () => {
  it("removes drafts older than a day, their files first", async () => {
    const drafts = [
      { id: "d1", owner_id: "u1" },
      { id: "d2", owner_id: "u2" },
    ];
    const { client, removed, selectFilters, deleteFilters } = fakeSecret(drafts, { "u1/d1": ["original.jpg"] });
    expect(await cleanAbandonedDrafts(client, now)).toEqual({ removed: 2 });
    expect(removed).toEqual(["originals/u1/d1/original.jpg"]);
    const dayAgo = "2026-12-12T12:00:00.000Z";
    expect(selectFilters).toEqual([
      ["is", "original_path", null],
      ["lt", "created_at", dayAgo],
      ["limit", 200],
    ]);
    // The delete repeats the conditions, so a draft finished meanwhile stays.
    expect(deleteFilters).toEqual([
      ["in", "id", ["d1", "d2"]],
      ["is", "original_path", null],
      ["lt", "created_at", dayAgo],
    ]);
  });

  it("does nothing when there is nothing to clean", async () => {
    const { client, del } = fakeSecret([], {});
    expect(await cleanAbandonedDrafts(client, now)).toEqual({ removed: 0 });
    expect(del).not.toHaveBeenCalled();
  });
});

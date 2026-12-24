import { describe, expect, it } from "vitest";
import { listFiles } from "./storage";

/** A storage client over a fixed tree: folder → entries (folders have no id). */
function storageOver(tree: Record<string, { name: string; id: string | null }[]>) {
  return {
    storage: {
      from: () => ({
        list: async (folder: string, { limit, offset }: { limit: number; offset: number }) => ({
          data: (tree[folder] ?? []).slice(offset, offset + limit),
          error: null,
        }),
      }),
    },
  } as unknown as Parameters<typeof listFiles>[0];
}

describe("listFiles", () => {
  it("walks every level of a folder", async () => {
    const client = storageOver({
      a: [
        { name: "x", id: null },
        { name: "f1", id: "1" },
      ],
      "a/x": [{ name: "y", id: null }],
      "a/x/y": [{ name: "f2", id: "2" }],
    });
    expect(await listFiles(client, "b", "a")).toEqual({ files: ["a/f1", "a/x/y/f2"] });
  });

  it("lists a folder of more files than storage answers at once", async () => {
    const many = Array.from({ length: 1001 }, (_, i) => ({ name: `f${i}`, id: String(i) }));
    const listed = await listFiles(storageOver({ a: many }), "b", "a");
    expect("files" in listed && listed.files).toHaveLength(1001);
  });

  it("returns nothing for a folder that does not exist", async () => {
    expect(await listFiles(storageOver({}), "b", "missing")).toEqual({ files: [] });
  });

  it("passes on a listing error", async () => {
    const client = {
      storage: { from: () => ({ list: async () => ({ data: null, error: { message: "denied" } }) }) },
    } as unknown as Parameters<typeof listFiles>[0];
    expect(await listFiles(client, "b", "a")).toEqual({ error: { message: "denied" } });
  });
});

import { describe, expect, it } from "vitest";
import { deleteRemovedFiles, removedFolders, sweepRemovedWorks } from "./removed-files";

const now = new Date("2026-12-24T12:00:00Z");
const work = (id: string, more: Partial<{ owner_id: string | null; original_path: string | null; approved_at: string | null }> = {}) => ({
  id,
  code: `code0${id}`,
  owner_id: "u1" as string | null,
  original_path: `u1/${id}/original.jpg` as string | null,
  approved_at: "2026-12-01T00:00:00Z" as string | null,
  ...more,
});

/** A secret-key client: the works due, the files stored, and a folder whose files cannot be removed. */
function fakeSecret(works: ReturnType<typeof work>[], stored: string[], stuck?: string) {
  const files = new Set(stored);
  const rows: string[] = [];
  const filters: unknown[][] = [];
  const query: Record<string, unknown> = {};
  for (const m of ["eq", "lt", "order", "limit"]) query[m] = (...args: unknown[]) => (filters.push([m, ...args]), query);
  query.overrideTypes = async () => ({ data: works, error: null });
  const write = (what: string) => {
    const c = {
      eq: (column: string, value: string) => {
        if (column === "id") rows.push(`${what} ${value}`);
        return c;
      },
      then: (resolve: (v: unknown) => unknown) => resolve({ error: null }),
    };
    return c;
  };
  const client = {
    from: () => ({ select: () => query, delete: () => write("delete"), update: () => write("done") }),
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string) => {
          const inside = [...files].filter((f) => f.startsWith(`${bucket}/${folder}/`));
          return { data: inside.map((f) => ({ name: f.slice(`${bucket}/${folder}/`.length), id: f })), error: null };
        },
        remove: async (paths: string[]) => {
          if (stuck && paths.some((p) => p.startsWith(stuck))) return { error: { message: "storage down" } };
          for (const p of paths) files.delete(`${bucket}/${p}`);
          return { error: null };
        },
      }),
    },
  } as unknown as Parameters<typeof sweepRemovedWorks>[0];
  return { client, files, rows, filters };
}

describe("a removed work's files", () => {
  it("are looked for only in the work's own folders", () => {
    expect(removedFolders(work("1")).map((f) => `${f.bucket}/${f.folder}`)).toEqual([
      "originals/u1/1",
      "artworks/code01",
      "narrations/code01",
    ]);
    const imported = work("2", { owner_id: null, original_path: "catalog/code02/original-r1.jpg" });
    expect(removedFolders(imported)[0]).toEqual({ bucket: "originals", folder: "catalog/code02" });
    // A path that is not <owner>/<work>/<file> never becomes a wider folder.
    for (const original_path of [null, "", "original.jpg", "catalog/original.jpg", "a/b/c/original.jpg"]) {
      const folders = removedFolders(work("3", { owner_id: null, original_path }));
      expect(folders.filter((f) => f.bucket === "originals"), String(original_path)).toEqual([]);
    }
  });

  it("go from every bucket, and one failure does not keep the others", async () => {
    const stored = ["originals/u1/1/original.jpg", "originals/u1/1/voice.webm", "artworks/code01/share.jpg", "narrations/code01/a.mp3"];
    const all = fakeSecret([], [...stored, "originals/u1/2/original.jpg"]);
    expect(await deleteRemovedFiles(all.client, work("1"))).toBeNull();
    expect([...all.files]).toEqual(["originals/u1/2/original.jpg"]);
    const some = fakeSecret([], stored, "u1/1/");
    expect(await deleteRemovedFiles(some.client, work("1"))).toBe("remove originals: storage down");
    expect([...some.files]).toEqual(stored.slice(0, 2));
  });
});

describe("the daily second pass", () => {
  it("takes only works removed over 3 hours ago, and forgets the row of one never shown", async () => {
    const works = [work("1"), work("2", { approved_at: null }), work("3", { approved_at: null, owner_id: null, original_path: "catalog/code03/original.jpg" })];
    const { client, files, rows, filters } = fakeSecret(works, ["originals/u1/1/late.jpg"]);
    expect(await sweepRemovedWorks(client, now)).toEqual({ swept: 3 });
    expect(files.size).toBe(0);
    expect(rows).toEqual(["done 1", "delete 2", "done 3"]);
    expect(filters.slice(0, 2)).toEqual([
      ["eq", "status", "removed"],
      ["lt", "files_due_at", "2026-12-24T09:00:00.000Z"],
    ]);
  });

  it("keeps a work due when its files could not go, and still does the others", async () => {
    const { client, rows } = fakeSecret([work("1"), work("2")], ["originals/u1/1/original.jpg"], "u1/1/");
    expect(await sweepRemovedWorks(client, now)).toEqual({ error: "remove originals: storage down" });
    expect(rows).toEqual(["done 2"]);
  });
});

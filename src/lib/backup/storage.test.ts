import { describe, expect, it } from "vitest";
import {
  backupProblem,
  cacheSeconds,
  listFiles,
  localPath,
  PAGE_SIZE,
  restorable,
  stillStored,
  summarize,
  type ListEntry,
  type StoredFile,
} from "./storage";

const file = (name: string, size = 10, mimetype = "image/webp"): ListEntry => ({
  name,
  id: name,
  metadata: { size, mimetype },
});
const folder = (name: string): ListEntry => ({ name, id: null });

/** A fake list() over a tree of folders: each key is a prefix, each value that folder's entries. */
function fakeList(tree: Record<string, ListEntry[]>) {
  const calls: [string, number][] = [];
  const listPage = async (prefix: string, offset: number) => {
    calls.push([prefix, offset]);
    return (tree[prefix] ?? []).slice(offset, offset + PAGE_SIZE);
  };
  return { listPage, calls };
}

describe("listFiles", () => {
  it("walks into sub-folders and returns every file with its size and type", async () => {
    const { listPage } = fakeList({
      "": [folder("abc123"), file("readme.txt", 3, "text/plain")],
      abc123: [folder("v1")],
      "abc123/v1": [file("display.webp", 100), file("process-1.webp", 50)],
    });
    expect(await listFiles("artworks", listPage)).toEqual([
      { bucket: "artworks", path: "abc123/v1/display.webp", size: 100, contentType: "image/webp" },
      { bucket: "artworks", path: "abc123/v1/process-1.webp", size: 50, contentType: "image/webp" },
      { bucket: "artworks", path: "readme.txt", size: 3, contentType: "text/plain" },
    ]);
  });

  it("reads a folder with more entries than one page holds", async () => {
    const many = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => file(`f${String(i).padStart(5, "0")}.jpg`));
    const { listPage, calls } = fakeList({ "": many });
    const files = await listFiles("originals", listPage);
    expect(files).toHaveLength(PAGE_SIZE + 5);
    expect(calls).toEqual([
      ["", 0],
      ["", PAGE_SIZE],
    ]);
  });

  it("asks for one more page when a page is exactly full, and stops at the empty one", async () => {
    const { listPage, calls } = fakeList({ "": Array.from({ length: PAGE_SIZE }, (_, i) => file(`f${i}`)) });
    expect(await listFiles("originals", listPage)).toHaveLength(PAGE_SIZE);
    expect(calls).toHaveLength(2);
  });

  it("skips Supabase's empty-folder placeholder and files without metadata get safe defaults", async () => {
    const { listPage } = fakeList({ "": [{ name: ".emptyFolderPlaceholder", id: "x" }, { name: "a.bin", id: "a" }] });
    expect(await listFiles("narrations", listPage)).toEqual([
      { bucket: "narrations", path: "a.bin", size: 0, contentType: "application/octet-stream" },
    ]);
  });
});

describe("how long browsers may keep a file", () => {
  it("is kept in the backup and given back to a restore", async () => {
    const entry = { name: "a.webp", id: "a", metadata: { size: 1, mimetype: "image/webp", cacheControl: "max-age=60" } };
    const [stored] = await listFiles("artworks", fakeList({ "": [entry] }).listPage);
    expect(stored.cacheControl).toBe("60");
    expect(cacheSeconds(stored)).toBe("60");
  });

  it("is a year for public pictures of an older backup, Storage's own hour for the rest", () => {
    const old = { path: "a", size: 1, contentType: "image/webp" };
    expect(cacheSeconds({ ...old, bucket: "artworks" })).toBe("31536000");
    expect(cacheSeconds({ ...old, bucket: "originals" })).toBe("3600");
  });
});

describe("stillStored", () => {
  it("tells a file deleted since the listing from one still there", async () => {
    const many = Array.from({ length: PAGE_SIZE }, (_, i) => file(`f${i}`));
    const { listPage } = fakeList({ "": [file("top.jpg"), folder("u1")], "u1/w1": [...many, file("last.jpg")] });
    const there = (path: string) => stillStored({ bucket: "originals", path }, listPage);
    expect(await Promise.all(["top.jpg", "u1/w1/last.jpg"].map(there))).toEqual([true, true]);
    expect(await Promise.all(["gone.jpg", "u1", "u1/w1/gone.jpg", "u2/w9/a.jpg"].map(there))).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("localPath", () => {
  it("puts a file under its bucket's folder", () => {
    expect(localPath({ bucket: "originals", path: "u1/abc123/original.jpg" })).toBe("originals/u1/abc123/original.jpg");
  });

  it.each(["../etc/passwd", "a/../../b", "/abs", "a//b", "./a"])("refuses %s", (path) => {
    expect(() => localPath({ bucket: "artworks", path })).toThrow(/Unsafe path/);
  });

  it("refuses an unsafe bucket name", () => {
    expect(() => localPath({ bucket: "..", path: "a.jpg" })).toThrow(/Unsafe path/);
  });
});

describe("summarize", () => {
  it("counts files and bytes per bucket", () => {
    const files: StoredFile[] = [
      { bucket: "originals", path: "a", size: 5, contentType: "image/jpeg" },
      { bucket: "artworks", path: "b", size: 2, contentType: "image/webp" },
      { bucket: "originals", path: "c", size: 7, contentType: "audio/webm" },
    ];
    expect(summarize(files)).toEqual([
      { bucket: "artworks", files: 1, bytes: 2 },
      { bucket: "originals", files: 2, bytes: 12 },
    ]);
  });
});

describe("backupProblem", () => {
  const ok: StoredFile[] = [
    { bucket: "artworks", path: "a", size: 1, contentType: "image/webp" },
    { bucket: "originals", path: "b", size: 1, contentType: "image/jpeg" },
  ];

  it("accepts a backup with both required buckets and nothing failed", () => {
    expect(backupProblem(["artworks", "originals", "narrations"], ok, 0)).toBeNull();
  });

  it("flags a required bucket missing from the project", () => {
    expect(backupProblem(["artworks"], ok, 0)).toMatch(/originals not found/);
  });

  it("flags a required bucket with no files", () => {
    expect(backupProblem(["artworks", "originals"], ok.slice(0, 1), 0)).toMatch(/originals is empty/);
  });

  it("flags files that could not be downloaded", () => {
    expect(backupProblem(["artworks", "originals"], ok, 2)).toMatch(/2 file\(s\)/);
  });
});

describe("restorable", () => {
  const stored = (path: string): StoredFile => {
    const [bucket, ...rest] = path.split("/");
    return { bucket, path: rest.join("/"), size: 1, contentType: "image/webp" };
  };
  const work = (id: string, status: string, owner_id: string | null = "u1") => ({
    id,
    code: `code0${id}`,
    owner_id,
    status,
    original_path: `${owner_id ?? "catalog"}/${id}/original.jpg`,
    display_path: status === "approved" ? `code0${id}/v2/display.webp` : null,
  });

  it("leaves out removed works, deleted accounts, and public pictures of works not on show", () => {
    const works = [work("1", "approved"), work("2", "hidden"), work("3", "removed"), work("4", "approved", "locked"), work("5", "approved", null)];
    const back = [
      "originals/u1/1/original.jpg",
      "originals/u1/1/voice.webm",
      "artworks/code01/v2/display.webp",
      "originals/u1/2/original.jpg",
      "originals/locked/4/original.jpg",
      "originals/catalog/5/original.jpg",
      "artworks/code05/v2/share.jpg",
      "narrations/code01/used.mp3",
      "sections/anime/cover.webp",
    ];
    const out = [
      "artworks/code01/v1/display.webp",
      "artworks/code02/v1/display.webp",
      "originals/u1/3/original.jpg",
      "artworks/code03/v1/display.webp",
      "artworks/code04/v2/display.webp",
      "originals/deleted-account/9/original.jpg",
      "narrations/code03/old.mp3",
    ];
    const kept = restorable([...back, ...out].map(stored), {
      works,
      lockedOwners: new Set(["locked"]),
      narrationAudio: new Set(["code01/used.mp3"]),
    });
    expect(kept.map((f) => `${f.bucket}/${f.path}`)).toEqual(back);
  });
});

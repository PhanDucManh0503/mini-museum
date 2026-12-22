import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  IMPORTED_ARTIST,
  classify,
  codeFor,
  driveIdOfNote,
  importNote,
  parseFolderView,
  planImport,
  rotateImportedWork,
  saveImportedWork,
  titleFromFile,
  type DriveFile,
  type NewWork,
} from "./drive-import";
import { ANONYMOUS_ARTIST } from "./schema";

const entry = (id: string, href: string, title: string) =>
  `<div class="flip-entry" id="entry-${id}" tabindex="0"><div class="flip-entry-info">` +
  `<a href="${href}" target="_blank">` +
  `<div class="flip-entry-thumb"></div><div class="flip-entry-list-icon"></div>` +
  `<div class="flip-entry-title">${title}</div></a></div></div>`;

describe("reading the Drive folder", () => {
  it("lists folders and files from the public folder view", () => {
    const html =
      entry("f1-x", "https://drive.google.com/drive/folders/f1-x", "Chân dung") +
      entry("a_b2", "https://drive.google.com/file/d/a_b2/view?usp=drive_web", "Tom &amp; Jerry.jpg");
    expect(parseFolderView(html)).toEqual([
      { id: "f1-x", name: "Chân dung", folder: true },
      { id: "a_b2", name: "Tom & Jerry.jpg", folder: false },
    ]);
  });

  it("puts each image in its section, medium or game, by folder", () => {
    expect(classify("2D/anime/bút bi xanh")).toEqual({ theme: "anime", medium: "but-bi-xanh" });
    expect(classify("2D/manga/Màu chì")).toEqual({ theme: "manga", medium: "chi-mau" });
    expect(classify("Chân dung/chì than")).toEqual({ theme: "chan-dung", medium: "chi-than" });
    expect(classify("2D/game/honkai star rail")).toEqual({ theme: "game", fandom: "Honkai: Star Rail" });
    expect(classify("2D/game/genshin impact")).toEqual({ theme: "game", fandom: "Genshin Impact" });
    expect(classify("2D/anime/sáp màu")).toEqual({ theme: "anime" });
    expect(classify("Phong cảnh")).toBeNull();
  });

  it("takes a first title from the file name", () => {
    expect(titleFromFile("chizuru.jpg")).toBe("Chizuru");
    expect(titleFromFile("GO BEYOND.png")).toBe("Go beyond");
    expect(titleFromFile("cô gái.webp")).toBe("Cô gái");
    expect(titleFromFile("1796890791427_abc.jpg")).toBe("Chưa đặt tên");
  });

  it("gives a file the code it got before, so printed QR codes keep working", () => {
    expect(codeFor("1XtWZAYUvGbWQ-kARGRUiiobVyGk4D_NR", new Set())).toBe("ubzbmu");
    expect(codeFor("1PWYxbuIIR-ObpdBMrEno66HQtb3OjFd4", new Set())).toBe("r31zvl");
    const other = codeFor("1PWYxbuIIR-ObpdBMrEno66HQtb3OjFd4", new Set(["r31zvl"]));
    expect(other).toMatch(/^[a-z0-9]{6}$/);
    expect(other).not.toBe("r31zvl");
  });

  it("finds the Drive id in an import line, and nothing in another note", () => {
    expect(driveIdOfNote(importNote("abc"))).toBe("abc");
    expect(driveIdOfNote("Trùng tranh")).toBeNull();
    expect(driveIdOfNote(null)).toBeNull();
  });

  it("shows imported works under the anonymous name visitors see elsewhere", () => {
    expect(IMPORTED_ARTIST).toBe(ANONYMOUS_ARTIST);
  });
});

const file = (id: string, path = "2D/anime/chì màu", name = `${id}.jpg`): DriveFile => ({ id, name, path });
const project = {
  themes: new Set(["anime", "game"]),
  mediums: new Set(["chi-mau"]),
  now: new Date("2026-12-21T10:00:00Z"),
};

describe("choosing what to import", () => {
  it("skips files in already or ignored without a word, and says why it skips the others", () => {
    const files = [
      file("done"),
      file("ignored"),
      file("new"),
      file("loose", "Phong cảnh"),
      file("portrait", "Chân dung/chì màu"),
      file("crayon", "2D/anime/chì than"),
    ];
    const done = new Set(["done"]);
    const plan = planImport({ files, done, ignored: new Set(["ignored"]), taken: new Set(), ...project });
    expect(plan.add.map((w) => w.file.id)).toEqual(["new"]);
    expect(plan.add[0]).toMatchObject({ theme: "anime", medium: "chi-mau", title: "New" });
    expect(plan.skipped.map((s) => [s.file.id, s.reason])).toEqual([
      ["loose", "thư mục không khớp cách chia 2D/… hoặc Chân dung/…"],
      ["portrait", 'project không có khu "chan-dung"'],
      ["crayon", 'project không có chất liệu "chi-than"'],
    ]);
  });

  it("gives codes not taken by any work nor by each other, dated in folder order", () => {
    const first = codeFor("a", new Set());
    const plan = planImport({
      files: [file("a"), file("b", "2D/game/Genshin Impact")],
      done: new Set(),
      ignored: new Set(),
      taken: new Set([first]),
      ...project,
    });
    const [a, b] = plan.add;
    expect(a.code).not.toBe(first);
    expect(b.code).not.toBe(a.code);
    expect(b).toMatchObject({ theme: "game", fandom: "Genshin Impact" });
    expect(Date.parse(a.createdAt) - Date.parse(b.createdAt)).toBe(1000);
  });
});

type Call = { op: string; table?: string; bucket?: string; path?: string; row?: Record<string, unknown> };

/** A fake Supabase recording what is written; `fail` makes one step return an error. */
function fakeDb(options: { fail?: "insert" | "audit" | "display"; work?: Record<string, unknown>; original?: Buffer } = {}) {
  const calls: Call[] = [];
  const uploads = new Map<string, Buffer>();
  const error = (message: string) => ({ message });
  const db = {
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, body: Buffer) => {
          if (options.fail === "display" && path.endsWith("display.webp")) return { data: null, error: error("nope") };
          calls.push({ op: "upload", bucket, path });
          uploads.set(`${bucket}/${path}`, body);
          return { data: {}, error: null };
        },
        remove: async (paths: string[]) => {
          calls.push({ op: "remove", bucket, path: paths.join() });
          return { data: [], error: null };
        },
        download: async () => ({ data: new Blob([new Uint8Array(options.original ?? Buffer.alloc(0))]), error: null }),
      }),
    },
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        calls.push({ op: "insert", table, row });
        const failed = options.fail === (table === "artworks" ? "insert" : "audit");
        const result = { data: failed ? null : { id: "work-1" }, error: failed ? error("nope") : null };
        return Object.assign(Promise.resolve(result), { select: () => ({ single: async () => result }) });
      },
      delete: () => ({
        eq: async (_: string, id: string) => {
          calls.push({ op: "delete", table, row: { id } });
          return { error: null };
        },
      }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: options.work ?? null, error: null }) }) }),
      update: (row: Record<string, unknown>) => ({
        eq: async () => {
          calls.push({ op: "update", table, row });
          return { error: null };
        },
      }),
    }),
  };
  return { db: db as unknown as Parameters<typeof saveImportedWork>[0], calls, uploads };
}

/** A 40×20 photo taken with the phone on its side (EXIF orientation 6: shown 20×40), with a camera note. */
const sideways = () =>
  sharp({ create: { width: 40, height: 20, channels: 3, background: "#c33" } })
    .jpeg()
    .withMetadata({ orientation: 6, exif: { IFD0: { ImageDescription: "secret" } } })
    .toBuffer();

const work: NewWork = {
  code: "abc123",
  title: "Chizuru",
  theme: "anime",
  medium: "chi-mau",
  createdAt: "2026-12-21T10:00:00.000Z",
  file: file("drive-1"),
};

describe("saving an imported work", () => {
  it("uploads the pictures before the row, then logs the Drive file", async () => {
    const { db, calls, uploads } = fakeDb();
    await saveImportedWork(db, work, await sideways());

    expect(calls.map((c) => `${c.op} ${c.bucket ?? c.table}${c.path ? `/${c.path}` : ""}`)).toEqual([
      "upload originals/catalog/abc123/original.jpg",
      "upload artworks/abc123/v1/display.webp",
      "upload artworks/abc123/v1/texture.webp",
      "upload artworks/abc123/v1/share.jpg",
      "insert artworks",
      "insert audit_log",
    ]);
    const original = await sharp(uploads.get("originals/catalog/abc123/original.jpg")).metadata();
    expect([original.width, original.height]).toEqual([20, 40]);
    expect([original.orientation, original.exif]).toEqual([undefined, undefined]);
    expect(calls[4].row).toMatchObject({
      code: "abc123",
      owner_id: null,
      artist_name: "Ẩn danh",
      status: "approved",
      medium: "chi-mau",
      fandom: null,
      original_path: "catalog/abc123/original.jpg",
      image_width: 20,
      image_height: 40,
      image_version: 1,
      display_path: "abc123/v1/display.webp",
      process_steps: 0,
      approved_at: work.createdAt,
    });
    expect(calls[5].row).toEqual({ action: "import", artwork_id: "work-1", note: "drive:drive-1" });
  });

  it("writes no log when the row fails", async () => {
    const { db, calls } = fakeDb({ fail: "insert" });
    await expect(saveImportedWork(db, work, await sideways())).rejects.toThrow("insert abc123: nope");
    expect(calls.filter((c) => c.table === "audit_log")).toEqual([]);
  });

  it("deletes the row again when its log fails, so the next run imports the file under the same code", async () => {
    const { db, calls } = fakeDb({ fail: "audit" });
    await expect(saveImportedWork(db, work, await sideways())).rejects.toThrow("audit_log abc123: nope");
    expect(calls.at(-1)).toEqual({ op: "delete", table: "artworks", row: { id: "work-1" } });
  });
});

describe("turning an imported work", () => {
  const imported = {
    id: "work-1",
    owner_id: null,
    status: "approved",
    original_path: "catalog/abc123/original.jpg",
    image_version: 1,
    process_steps: 0,
  };
  const upright = () => sharp({ create: { width: 40, height: 20, channels: 3, background: "#3c3" } }).jpeg().toBuffer();

  it("replaces the original and shows the next version of its pictures", async () => {
    const { db, calls, uploads } = fakeDb({ work: imported, original: await upright() });
    expect(await rotateImportedWork(db, "abc123", 90)).toEqual({ version: 2 });

    expect(calls.filter((c) => c.op === "upload").map((c) => `${c.bucket}/${c.path}`)).toEqual([
      "originals/catalog/abc123/original-r1.jpg",
      "artworks/abc123/v2/display.webp",
      "artworks/abc123/v2/texture.webp",
      "artworks/abc123/v2/share.jpg",
    ]);
    const original = await sharp(uploads.get("originals/catalog/abc123/original-r1.jpg")).metadata();
    expect([original.width, original.height]).toEqual([20, 40]);
    expect(calls.at(-2)?.row).toEqual({
      original_path: "catalog/abc123/original-r1.jpg",
      image_version: 2,
      image_width: 20,
      image_height: 40,
      display_path: "abc123/v2/display.webp",
      texture_path: "abc123/v2/texture.webp",
      share_path: "abc123/v2/share.jpg",
    });
    // Only once the row points at the turned one.
    expect(calls.at(-1)).toEqual({ op: "remove", bucket: "originals", path: "catalog/abc123/original.jpg" });
  });

  it("leaves the work and its original alone when it fails half-way, so a retry turns it once", async () => {
    const { db, calls } = fakeDb({ fail: "display", work: imported, original: await upright() });
    await expect(rotateImportedWork(db, "abc123", 90)).rejects.toThrow("display.webp: nope");
    expect(calls.map((c) => `${c.op} ${c.path}`)).toEqual(["upload catalog/abc123/original-r1.jpg"]);
  });

  it("gives every turn a new file, also for an original kept as WebP", async () => {
    for (const [from, to] of [
      ["catalog/abc123/original-r1.jpg", "catalog/abc123/original-r2.jpg"],
      ["catalog/abc123/original.webp", "catalog/abc123/original-r1.jpg"],
    ]) {
      const { db, calls } = fakeDb({ work: { ...imported, original_path: from }, original: await upright() });
      await rotateImportedWork(db, "abc123", 90);
      expect([calls[0].path, calls.at(-1)?.path]).toEqual([to, from]);
    }
  });

  it("only turns the original of a hidden work, which gets new pictures when shown again", async () => {
    const { db, calls } = fakeDb({ work: { ...imported, status: "hidden" }, original: await upright() });
    expect(await rotateImportedWork(db, "abc123", 180)).toEqual({ version: 1 });
    expect(calls.filter((c) => c.op === "upload")).toHaveLength(1);
    expect(calls.at(-2)?.row).toEqual({
      original_path: "catalog/abc123/original-r1.jpg",
      image_width: 40,
      image_height: 20,
    });
  });

  it("refuses students' works, works with process photos and unknown codes", async () => {
    const student = fakeDb({ work: { ...imported, owner_id: "u1", original_path: "u1/w1/original.jpg" } }).db;
    await expect(rotateImportedWork(student, "abc123", 90)).rejects.toThrow("không phải tranh nhập từ Drive");
    const steps = fakeDb({ work: { ...imported, process_steps: 3 } }).db;
    await expect(rotateImportedWork(steps, "abc123", 90)).rejects.toThrow("ảnh quá trình vẽ");
    await expect(rotateImportedWork(fakeDb().db, "zzz999", 90)).rejects.toThrow("không có tranh zzz999");
  });
});

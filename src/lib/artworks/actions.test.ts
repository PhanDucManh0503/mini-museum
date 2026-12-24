import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Posting and editing (./actions.ts, ./edit-actions.ts) against a small database and file store in memory: what
 * happens when two tabs, or the same request twice, meet on one work (P1.18).
 */
type Row = Record<string, unknown>;
const world = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  files: new Set<string>(),
  accepting: true,
  /** Runs once, just before the next write to `artworks`: what another request does meanwhile. */
  meanwhile: null as (() => void) | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getCurrentProfile: async () => ({ id: OWNER, status: "active" }) }));
vi.mock("@/lib/auth/rules-consent", () => ({ needsRulesConsent: () => false, RULES_REFUSAL: "rules" }));
vi.mock("@/lib/settings/read", () => ({ fetchSiteSettings: async () => ({ accepting: world.accepting }) }));
vi.mock("@/lib/limits", () => ({ checkSubmissionLimit: async () => ({ ok: true }) }));
vi.mock("./repository", () => ({
  listSections: async () => [{ id: "anime", acceptsNew: true }],
  listMediums: async () => [],
}));
vi.mock("./sections", async (real) => ({ ...(await real<object>()), mayChooseSection: () => true }));
vi.mock("./check-image", () => ({ checkImage: async () => ({ ok: true, width: 800, height: 600 }) }));
vi.mock("./thumbnail", async (real) => ({ ...(await real<object>()), makeThumbnail: async () => new Uint8Array(1) }));
vi.mock("@/lib/supabase/admin", () => ({ adminSupabase: () => ({ from: table, storage: { from: () => bucket } }) }));

const OWNER = "20000000-0000-4000-8000-000000000001";

function table(name: string) {
  const rows = (world.tables[name] ??= []);
  const tests: ((r: Row) => boolean)[] = [];
  let write: (() => Row[]) | null = null;
  let sort: string | null = null;
  let max = Infinity;
  const matching = () => rows.filter((r) => tests.every((t) => t(r)));
  const run = () => {
    if (write && name === "artworks" && world.meanwhile) {
      const other = world.meanwhile;
      world.meanwhile = null;
      other();
    }
    const found = write ? write() : matching();
    if (sort) found.sort((a, b) => String(a[sort!]).localeCompare(String(b[sort!])));
    return found.slice(0, max).map((r) => ({ ...r }));
  };
  const query = {
    select: () => query,
    eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), query),
    is: (k: string, v: unknown) => (tests.push((r) => (r[k] ?? null) === v), query),
    order: (k: string) => ((sort = k), query),
    limit: (n: number) => ((max = n), query),
    update: (values: Row) => ((write = () => matching().map((r) => Object.assign(r, values))), query),
    insert: (values: Row) => {
      write = () => {
        const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), original_path: null, ...values };
        rows.push(row);
        return [row];
      };
      return query;
    },
    upsert: (values: Row) => {
      write = () => {
        const old = rows.find((r) => r.artwork_id === values.artwork_id);
        if (old) return [Object.assign(old, values)];
        rows.push(values);
        return [values];
      };
      return query;
    },
    maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
    single: async () => ({ data: run()[0], error: null }),
    then: (done: (r: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: run(), error: null }).then(done),
  };
  return query;
}

const bucket = {
  createSignedUploadUrl: async (path: string) => ({ data: { token: `t:${path}` }, error: null }),
  download: async (path: string) =>
    world.files.has(path)
      ? { data: new Blob(["picture"]), error: null }
      : { data: null, error: { message: "not found" } },
  upload: async (path: string) => (world.files.add(path), { error: null }),
  remove: async (paths: string[]) => (paths.forEach((p) => world.files.delete(p)), { error: null }),
  move: async (from: string, to: string) => {
    if (!world.files.delete(from)) return { error: { message: "not found" } };
    world.files.add(to);
    return { error: null };
  },
};

import { finishSubmission, startSubmission } from "./actions";
import { finishEdit, startEdit } from "./edit-actions";

const form = (title: string) => ({
  title,
  theme: "anime",
  medium: "",
  fandom: "",
  description: "",
  confirmOwnWork: "on",
  imageType: "image/jpeg",
  imageBytes: "1000",
});
const works = () => world.tables.artworks;

async function start(title: string, previous?: string) {
  const started = await startSubmission(form(title), previous);
  if ("error" in started) throw new Error(started.error);
  return started;
}

beforeEach(() => {
  world.tables = { artworks: [], artwork_edits: [] };
  world.files.clear();
  world.accepting = true;
  world.meanwhile = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("posting", () => {
  it("keeps two drawings posted from two tabs at once apart", async () => {
    const a = await start("Mèo");
    world.files.add(a.path);
    const b = await start("Chó");
    world.files.add(b.path);
    const codes = [await finishSubmission(a.artworkId, "image/jpeg"), await finishSubmission(b.artworkId, "image/jpeg")];
    expect(new Set(codes.map((c) => "code" in c && c.code)).size).toBe(2);
    expect(works().map((w) => w.title)).toEqual(["Mèo", "Chó"]);
    expect([...world.files]).toEqual(expect.arrayContaining([a.path, b.path]));
  });

  it("goes on with the same form's unfinished work, and takes over one too old to be in use", async () => {
    const a = await start("Mèo");
    expect((await start("Mèo con", a.artworkId)).artworkId).toBe(a.artworkId);
    works()[0].created_at = new Date(Date.now() - 4 * 3600_000).toISOString();
    expect((await start("Chó")).artworkId).toBe(a.artworkId);
    expect(works()).toHaveLength(1);
    expect(works()[0].title).toBe("Chó");
  });

  it("never piles up more than ten unfinished works", async () => {
    for (let i = 0; i < 14; i++) await start("Mèo");
    expect(works()).toHaveLength(10);
  });

  it("does not post a second copy, or change the first, when only the answer was lost", async () => {
    const a = await start("Mèo");
    world.files.add(a.path);
    const sent = await finishSubmission(a.artworkId, "image/jpeg");
    expect(await finishSubmission(a.artworkId, "image/jpeg")).toEqual(sent);
    expect(await startSubmission(form("Mèo con"), a.artworkId)).toEqual({
      error: expect.stringContaining("code" in sent ? sent.code : "?"),
    });
    expect(works().map((w) => w.title)).toEqual(["Mèo"]);
    expect(world.files.has(a.path)).toBe(true);
  });

  it("does not record files of a work a retry has just taken over", async () => {
    const a = await start("Mèo");
    world.files.add(a.path);
    world.meanwhile = () => (works()[0].created_at = "2030-01-01T00:00:00.000Z");
    expect(await finishSubmission(a.artworkId, "image/jpeg")).toHaveProperty("error");
    expect(works()[0].original_path).toBeNull();
  });
});

describe("editing", () => {
  const id = "10000000-0000-4000-8000-000000000001";
  const folder = `${OWNER}/${id}`;
  const upload = async () => {
    const started = await startEdit("abc234", form("Mèo mới"));
    if ("error" in started) throw new Error(started.error);
    world.files.add(started.picture!.path);
    return { path: started.picture!.path, send: { token: started.token, imageType: "image/jpeg" } };
  };
  beforeEach(() => {
    world.files.add(`${folder}/original.jpg`);
    works().push({
      id,
      code: "abc234",
      owner_id: OWNER,
      title: "Mèo",
      theme: "anime",
      medium: null,
      status: "pending",
      original_path: `${folder}/original.jpg`,
      image_width: 800,
      image_height: 600,
      edited_at: "2026-12-24T00:00:00.000Z",
    });
  });

  it("sent twice, one after the other, keeps the new picture", async () => {
    const { path, send } = await upload();
    expect(await finishEdit("abc234", form("Mèo mới"), send)).toEqual({ code: "abc234", outcome: "saved" });
    expect(await finishEdit("abc234", form("Mèo mới"), send)).toEqual({ code: "abc234", outcome: "saved" });
    expect(works()[0].original_path).toBe(path);
    expect(world.files.has(path)).toBe(true);
    expect(world.files.has(`${folder}/original.jpg`)).toBe(false);
  });

  it("sent twice at once, the one that loses deletes nothing", async () => {
    const { path, send } = await upload();
    world.meanwhile = () => Object.assign(works()[0], { original_path: path, edited_at: "2026-12-24T01:00:00.000Z" });
    expect(await finishEdit("abc234", form("Mèo mới"), send)).toHaveProperty("error");
    expect(world.files.has(path)).toBe(true);
  });

  it("a teacher deciding first wins, and the unused picture goes", async () => {
    const { path, send } = await upload();
    world.meanwhile = () => (works()[0].status = "approved");
    expect(await finishEdit("abc234", form("Mèo mới"), send)).toHaveProperty("error");
    expect(world.files.has(path)).toBe(false);
    expect(world.files.has(`${folder}/original.jpg`)).toBe(true);
  });

  it("without an upload cannot get round edits being turned off", async () => {
    world.accepting = false;
    const text = { ...form("Mèo mới"), imageType: "" };
    expect(await finishEdit("abc234", text, { token: "aaaaaaaaaaaa", imageType: null })).toHaveProperty("error");
    expect(works()[0].title).toBe("Mèo");
  });
});

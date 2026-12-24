import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_MODEL } from "../ai/embedding";
import { RULES_VERSION } from "../auth/rules";
import {
  consentedCodes,
  embeddingText,
  sourceHash,
  staleSources,
  syncEmbeddings,
  toSources,
  type EmbeddingSource,
  type OwnedWork,
} from "./embeddings";
import type { PublishedRow } from "./published";

function row(code: string, extra: Partial<PublishedRow> = {}): PublishedRow {
  return {
    code,
    status: "approved",
    title: `Tranh ${code}`,
    theme: "game",
    medium: "chi-mau",
    fandom: "Genshin Impact",
    description: "Vẽ Furina",
    narration: null,
    artist_name: "Bạn Hai",
    artist_code: "stud02",
    image_width: 800,
    image_height: 600,
    display_path: `${code}/v1/display.webp`,
    texture_path: `${code}/v1/texture.webp`,
    share_path: `${code}/v1/share.jpg`,
    approved_at: "2026-12-20T00:00:00Z",
    ...extra,
  };
}

const sections = new Map([["game", "Game"]]);
const mediums = new Map([["chi-mau", "Chì màu"]]);
const source: EmbeddingSource = toSources([row("aaa111")], sections, mediums)[0];

describe("what a work is embedded from", () => {
  it("is its title, section, medium, fandom and description, never its artist", () => {
    expect(embeddingText(source)).toBe(
      "Tranh aaa111\nKhu: Game\nChất liệu: Chì màu\nNhân vật từ: Genshin Impact\nVẽ Furina",
    );
    expect(embeddingText({ ...source, medium: null, fandom: null, description: null })).toBe("Tranh aaa111\nKhu: Game");
  });

  it("takes only works on show with a picture", () => {
    const rows = [
      row("aaa111"),
      row("bbb222", { status: "hidden", title: null, theme: null, texture_path: null }),
      row("ccc333", { texture_path: null }),
    ];
    expect(toSources(rows, sections, mediums).map((s) => s.code)).toEqual(["aaa111"]);
  });

  it("changes its hash with the picture or the words, not otherwise", () => {
    expect(sourceHash(source)).toMatch(/^[0-9a-f]{64}$/);
    expect(sourceHash({ ...source })).toBe(sourceHash(source));
    expect(sourceHash({ ...source, texturePath: "aaa111/v2/texture.webp" })).not.toBe(sourceHash(source));
    expect(sourceHash({ ...source, section: "Danh nhân" })).not.toBe(sourceHash(source));
  });

  it("is stale when missing or made from something else", () => {
    const other = { ...source, code: "bbb222" };
    const third = { ...source, code: "ccc333" };
    const made = [
      { code: "aaa111", source_hash: sourceHash(source) },
      { code: "bbb222", source_hash: "0".repeat(64) },
    ];
    expect(staleSources([source, other, third], made).map((s) => s.code)).toEqual(["bbb222", "ccc333"]);
  });
});

const student = (code: string, rules_version: string): OwnedWork => ({
  code,
  owner_id: `owner-${code}`,
  owner: { role: "student", status: "active", rules_version },
});
const imported = (code: string): OwnedWork => ({ code, owner_id: null, owner: null });

describe("consentedCodes", () => {
  it("holds back works whose owner has not accepted the current rules, or cannot be read", () => {
    const works: OwnedWork[] = [
      imported("aaa111"),
      student("bbb222", RULES_VERSION),
      student("ccc333", "2026-12-01-draft-1"),
      { code: "ddd444", owner_id: "gone", owner: null },
      // Admins are never asked to accept the students' rules.
      { code: "eee555", owner_id: "a", owner: { role: "admin", status: "active", rules_version: "2026-12-01-draft-1" } },
    ];
    expect([...consentedCodes(works)]).toEqual(["aaa111", "bbb222", "eee555"]);
  });
});

/**
 * A fake Supabase with these works on show, embeddings already made, and a picture for every path but `missing`.
 * The works are imported ones unless `owners` says otherwise.
 */
async function fakeSupabase(
  rows: PublishedRow[],
  made: { code: string; source_hash: string }[],
  { missing, owners = rows.map((r) => imported(r.code)) }: { missing?: string; owners?: OwnedWork[] } = {},
) {
  const picture = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#f00" } }).webp().toBuffer();
  const saved: Record<string, unknown>[] = [];
  const tables: Record<string, unknown[]> = {
    themes: [{ id: "game", label: "Game" }],
    mediums: [{ id: "chi-mau", label: "Chì màu" }],
    artwork_embeddings: made,
    artworks: owners,
  };
  /** A read that can be narrowed and paged like supabase-js's, and awaited as it is. */
  const query = (data: unknown[]) => {
    const whole = Promise.resolve({ data, error: null });
    return Object.assign(whole, {
      eq: () => query(data),
      order: () => query(data),
      range: async (from: number, to: number) => ({ data: data.slice(from, to + 1), error: null }),
    });
  };
  const supabase = {
    rpc: () => query(rows),
    from: (table: string) => ({
      select: () => query(tables[table]),
      upsert: async (value: Record<string, unknown>) => (saved.push(value), { error: null }),
    }),
    storage: {
      from: () => ({
        download: async (path: string) =>
          path === missing
            ? { data: null, error: { message: "not found" } }
            : { data: new Blob([new Uint8Array(picture)]), error: null },
      }),
    },
  };
  return { supabase: supabase as unknown as Parameters<typeof syncEmbeddings>[0]["supabase"], saved };
}

describe("syncEmbeddings", () => {
  afterEach(() => vi.restoreAllMocks());
  const values = [0.1, 0.2];

  it("embeds stale works up to the limit, as JPEG, and saves them with their hash", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const rows = [row("aaa111"), row("bbb222"), row("ccc333")];
    const { supabase, saved } = await fakeSupabase(rows, [{ code: "aaa111", source_hash: sourceHash(source) }]);
    const embed = vi.fn(async () => ({ values, costUsd: 0.001 }));

    const result = await syncEmbeddings({ supabase, embed, limit: 1 });

    expect(result).toEqual({ embedded: 1, failed: 0, left: 1, withheld: 0, costUsd: 0.001 });
    const sent = embed.mock.calls[0] as unknown as [{ text: string; jpeg: Uint8Array }];
    expect(sent[0].text).toContain("Tranh bbb222");
    expect((await sharp(sent[0].jpeg).metadata()).format).toBe("jpeg");
    expect(saved).toEqual([
      expect.objectContaining({
        code: "bbb222",
        model: EMBEDDING_MODEL,
        source_hash: sourceHash({
          ...source,
          code: "bbb222",
          texturePath: "bbb222/v1/texture.webp",
          title: "Tranh bbb222",
        }),
        embedding: "[0.1,0.2]",
      }),
    ]);
  });

  it("counts a work that fails and goes on with the others", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { supabase, saved } = await fakeSupabase([row("aaa111"), row("bbb222")], [], {
      missing: "aaa111/v1/texture.webp",
    });
    const result = await syncEmbeddings({ supabase, embed: async () => ({ values, costUsd: 0 }), limit: 10 });
    expect(result).toMatchObject({ embedded: 1, failed: 1, left: 0 });
    expect(saved.map((s) => s.code)).toEqual(["bbb222"]);
  });

  it("never sends a work whose owner accepted only earlier rules, and says how many it held back", async () => {
    const rows = [row("aaa111"), row("bbb222")];
    const owners = [student("aaa111", "2026-12-01-draft-1"), student("bbb222", RULES_VERSION)];
    const { supabase, saved } = await fakeSupabase(rows, [], { owners });
    const embed = vi.fn(async () => ({ values, costUsd: 0 }));
    const result = await syncEmbeddings({ supabase, embed, limit: 10 });
    expect(result).toMatchObject({ embedded: 1, failed: 0, left: 0, withheld: 1 });
    expect(embed).toHaveBeenCalledTimes(1);
    expect(saved.map((s) => s.code)).toEqual(["bbb222"]);
  });

  it("stops at once when the AI refuses the account, instead of asking for every work", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { supabase } = await fakeSupabase([row("aaa111"), row("bbb222"), row("ccc333")], []);
    const embed = vi.fn(async () => {
      throw Object.assign(new Error("billing account needed"), { status: 403 });
    });
    const result = await syncEmbeddings({ supabase, embed, limit: 10 });
    expect(embed).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ embedded: 0, failed: 1, left: 2, refused: "billing account needed" });
  });

  it("reaches works behind ones that fail every time", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { supabase, saved } = await fakeSupabase([row("aaa111"), row("bbb222")], [], {
      missing: "aaa111/v1/texture.webp",
    });
    const result = await syncEmbeddings({ supabase, embed: async () => ({ values, costUsd: 0 }), limit: 1 });
    expect(result).toMatchObject({ embedded: 1, failed: 0, left: 1 });
    expect(saved.map((s) => s.code)).toEqual(["bbb222"]);
  });
});

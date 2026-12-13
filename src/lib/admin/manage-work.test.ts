import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { manageWork } from "./manage-work";

const artworkId = "10000000-0000-4000-8000-000000000001";

/** A fake client acting as an admin: one work, its public pictures, and what the database answers. */
async function fakeAdmin({
  work = { code: "abc123", status: "hidden", original_path: "u/1/original.png", image_version: 1 },
  rpcError = null as { code: string; message: string } | null,
  pictures = ["v1/display.webp", "v1/texture.webp", "v1/share.jpg"],
} = {}) {
  const original = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#228844" } })
    .png()
    .toBuffer();
  const uploads: string[] = [];
  const removed: string[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return rpcError ? { data: null, error: rpcError } : { data: "abc123", error: null };
  });
  const client = {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: work, error: null }) }) }) }),
    storage: {
      from: (bucket: string) => ({
        download: async () => ({ data: new Blob([new Uint8Array(original)]), error: null }),
        upload: async (path: string) => {
          uploads.push(`${bucket}/${path}`);
          return { data: { path }, error: null };
        },
        list: async (folder: string) => {
          if (folder === "abc123") return { data: [{ name: "v1", id: null }], error: null };
          const files = pictures.filter((p) => `abc123/${p}`.startsWith(`${folder}/`));
          return { data: files.map((p) => ({ name: p.split("/").pop(), id: p })), error: null };
        },
        remove: async (paths: string[]) => {
          removed.push(...paths.map((p) => `${bucket}/${p}`));
          return { data: [], error: null };
        },
      }),
    },
    rpc,
  } as unknown as Parameters<typeof manageWork>[0];
  return { client, uploads, removed, rpc };
}

describe("manageWork", () => {
  it.each([
    ["hide", "hidden"],
    ["remove", "removed"],
  ] as const)("%s: takes the work off first, then deletes its public pictures", async (op, status) => {
    const { client, removed, rpc } = await fakeAdmin();
    const result = await manageWork(
      client,
      op === "hide" ? { op, artworkId, note: "Bị báo cáo" } : { op, artworkId, note: "Bị báo cáo", sure: "on" },
    );
    expect(result).toEqual({ ok: true, code: "abc123" });
    expect(rpc).toHaveBeenCalledWith("admin_set_artwork_status", {
      artwork_id: artworkId,
      new_status: status,
      note: "Bị báo cáo",
    });
    expect(removed).toEqual([
      "artworks/abc123/v1/display.webp",
      "artworks/abc123/v1/texture.webp",
      "artworks/abc123/v1/share.jpg",
    ]);
  });

  it("keeps the pictures when the database refuses", async () => {
    const { client, removed } = await fakeAdmin({ rpcError: { code: "P0002", message: "no" } });
    expect(await manageWork(client, { op: "hide", artworkId, note: undefined })).toEqual({ ok: false, reason: "stale" });
    expect(removed).toEqual([]);
  });

  it("shows a hidden work again with new pictures of the next version", async () => {
    const { client, uploads, rpc } = await fakeAdmin();
    expect(await manageWork(client, { op: "show", artworkId })).toEqual({ ok: true, code: "abc123" });
    expect(uploads).toEqual([
      "artworks/abc123/v2/display.webp",
      "artworks/abc123/v2/texture.webp",
      "artworks/abc123/v2/share.jpg",
    ]);
    expect(rpc).toHaveBeenCalledWith("admin_set_artwork_status", {
      artwork_id: artworkId,
      new_status: "approved",
      version: 2,
      display_path: "abc123/v2/display.webp",
      texture_path: "abc123/v2/texture.webp",
      share_path: "abc123/v2/share.jpg",
    });
  });

  it("shows only a hidden work", async () => {
    const { client, uploads, rpc } = await fakeAdmin({
      work: { code: "abc123", status: "removed", original_path: "u/1/original.png", image_version: 1 },
    });
    expect(await manageWork(client, { op: "show", artworkId })).toEqual({ ok: false, reason: "stale" });
    expect(uploads).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("edits the details through the checked function", async () => {
    const { client, rpc } = await fakeAdmin();
    const op = {
      op: "edit" as const,
      artworkId,
      title: "Furina",
      theme: "game" as const,
      medium: undefined,
      fandom: "Genshin Impact",
      description: undefined,
    };
    expect(await manageWork(client, op)).toEqual({ ok: true, code: "abc123" });
    expect(rpc).toHaveBeenCalledWith("admin_edit_artwork", {
      artwork_id: artworkId,
      title: "Furina",
      theme: "game",
      medium: null,
      fandom: "Genshin Impact",
      description: null,
    });
  });
});

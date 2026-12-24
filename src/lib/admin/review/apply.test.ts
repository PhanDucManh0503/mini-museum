import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { decide } from "./apply";

const artworkId = "10000000-0000-4000-8000-000000000001";
/** The work's edited_at, as the queue page carries it back. */
const seen = "2026-12-20T08:00:00.123456+00:00";
type Work = {
  code: string;
  status: string;
  edited_at?: string;
  original_path: string | null;
  image_version: number;
  process_steps?: number;
  audio_path?: string | null;
};

/** A fake Supabase client acting as an admin: one work, its original, and what the database answers. */
async function fakeAdmin({
  work = {
    code: "abc123",
    status: "pending",
    edited_at: seen,
    original_path: "u/1/original.png",
    image_version: 0,
  } as Work | null,
  /** The work as it is when read again after a failure or an approval. */
  after = undefined as (Work & { owner?: { status: string } }) | undefined,
  rpcError = null as { code: string; message: string } | null,
  uploadError = null as { message: string } | null,
} = {}) {
  const original = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: "#cc3366" } })
    .png()
    .toBuffer();
  const uploads: { bucket: string; path: string; contentType?: string }[] = [];
  const downloads: string[] = [];
  const removed: string[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return rpcError ? { data: null, error: rpcError } : { data: work?.code ?? "abc123", error: null };
  });
  let reads = 0;
  const read = async () => ({ data: reads++ > 0 && after ? after : work, error: null });
  const client = {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: read }) }) }),
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => {
          downloads.push(`${bucket}/${path}`);
          return { data: new Blob([new Uint8Array(original)]), error: null };
        },
        upload: async (path: string, _body: Buffer, options: { contentType?: string }) => {
          uploads.push({ bucket, path, contentType: options.contentType });
          return { data: uploadError ? null : { path }, error: uploadError };
        },
        list: async (folder: string) => {
          if (folder === "abc123") return { data: [{ name: "v1", id: null }], error: null };
          const files = uploads.filter((u) => u.path.startsWith(`${folder}/`));
          return { data: files.map((u) => ({ name: u.path.split("/").pop(), id: u.path })), error: null };
        },
        remove: async (paths: string[]) => {
          removed.push(...paths);
          return { data: [], error: null };
        },
      }),
    },
    rpc,
  } as unknown as Parameters<typeof decide>[0];
  return { client, uploads, downloads, removed, rpc };
}

describe("decide", () => {
  it("approves: makes the public pictures of the next version, then records them", async () => {
    const { client, uploads, downloads, rpc } = await fakeAdmin();
    expect(await decide(client, { artworkId, seen, decision: "approve" })).toEqual({ ok: true, code: "abc123" });
    expect(downloads).toEqual(["originals/u/1/original.png"]);
    expect(uploads).toEqual([
      { bucket: "artworks", path: "abc123/v1/display.webp", contentType: "image/webp" },
      { bucket: "artworks", path: "abc123/v1/texture.webp", contentType: "image/webp" },
      { bucket: "artworks", path: "abc123/v1/share.jpg", contentType: "image/jpeg" },
    ]);
    expect(rpc).toHaveBeenCalledWith("review_artwork", {
      artwork_id: artworkId,
      decision: "approve",
      note: null,
      version: 1,
      display_path: "abc123/v1/display.webp",
      texture_path: "abc123/v1/texture.webp",
      share_path: "abc123/v1/share.jpg",
      seen_edited_at: seen,
    });
  });

  it("approves a work with drawing-process photos: they go next to its pictures, in the same version (QV.4)", async () => {
    const { client, uploads, downloads } = await fakeAdmin({
      work: { code: "abc123", status: "pending", edited_at: seen, original_path: "u/1/original.png", image_version: 0, process_steps: 2 },
    });
    expect(await decide(client, { artworkId, seen, decision: "approve" })).toEqual({ ok: true, code: "abc123" });
    expect(downloads).toEqual([
      "originals/u/1/original.png",
      "originals/u/1/process-1.jpg",
      "originals/u/1/process-2.jpg",
    ]);
    expect(uploads.slice(3)).toEqual([
      { bucket: "artworks", path: "abc123/v1/process-1.webp", contentType: "image/webp" },
      { bucket: "artworks", path: "abc123/v1/process-2.webp", contentType: "image/webp" },
    ]);
  });

  it("approves a work with the student's recording: copied as it is, next to its pictures (3D.7)", async () => {
    const { client, uploads, downloads } = await fakeAdmin({
      work: { code: "abc123", status: "pending", edited_at: seen, original_path: "u/1/original.png", image_version: 0, audio_path: "u/1/voice.m4a" },
    });
    expect(await decide(client, { artworkId, seen, decision: "approve" })).toEqual({ ok: true, code: "abc123" });
    expect(downloads).toEqual(["originals/u/1/original.png", "originals/u/1/voice.m4a"]);
    expect(uploads.slice(3)).toEqual([{ bucket: "artworks", path: "abc123/v1/voice.m4a", contentType: "audio/mp4" }]);
  });

  it("refuses or asks for changes without touching any picture", async () => {
    const { client, uploads, downloads, rpc } = await fakeAdmin();
    const result = await decide(client, { artworkId, seen, decision: "reject", note: "Không phải tranh tự vẽ" });
    expect(result).toEqual({ ok: true, code: "abc123" });
    expect([uploads, downloads]).toEqual([[], []]);
    expect(rpc).toHaveBeenCalledWith("review_artwork", {
      artwork_id: artworkId,
      decision: "reject",
      note: "Không phải tranh tự vẽ",
      seen_edited_at: seen,
    });
  });

  it.each([
    ["already decided", { status: "approved" }],
    ["an abandoned draft", { original_path: null }],
  ])("does not approve a work that is %s", async (_, change) => {
    const { client, uploads, rpc } = await fakeAdmin({
      work: { code: "abc123", status: "pending", edited_at: seen, original_path: "u/1/original.png", image_version: 0, ...change },
    });
    expect(await decide(client, { artworkId, seen, decision: "approve" })).toEqual({ ok: false, reason: "not_waiting" });
    expect(uploads).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("publishes nothing when the student changed the work after the admin's page was made", async () => {
    const { client, uploads, downloads, rpc } = await fakeAdmin({
      work: {
        code: "abc123",
        status: "pending",
        edited_at: "2026-12-20T08:05:00+00:00",
        original_path: "u/1/original.png",
        image_version: 0,
      },
    });
    expect(await decide(client, { artworkId, seen, decision: "approve" })).toEqual({ ok: false, reason: "changed" });
    expect([uploads, downloads]).toEqual([[], []]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("keeps the work pending when a picture cannot be saved", async () => {
    const { client, rpc } = await fakeAdmin({ uploadError: { message: "quota" } });
    const result = await decide(client, { artworkId, seen, decision: "approve" });
    expect(result).toMatchObject({ ok: false, reason: "failed", step: "upload public picture" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["P0002", "not_waiting"],
    // Changed while the pictures were being made: the database's own check.
    ["P0004", "changed"],
    ["42501", "not_admin"],
  ])("reads the database's refusal %s", async (code, reason) => {
    const { client } = await fakeAdmin({ rpcError: { code, message: "no" } });
    expect(await decide(client, { artworkId, seen, decision: "request_changes", note: "Sửa" })).toEqual({ ok: false, reason });
  });

  const v1 = ["abc123/v1/display.webp", "abc123/v1/texture.webp", "abc123/v1/share.jpg"];
  const approved = { code: "abc123", status: "approved", original_path: "u/1/original.png", image_version: 1 };

  it("deletes the public pictures of an approval that was not recorded", async () => {
    const { client, removed } = await fakeAdmin({ rpcError: { code: "P0004", message: "no" } });
    expect(await decide(client, { artworkId, seen, decision: "approve" })).toEqual({ ok: false, reason: "changed" });
    expect(removed).toEqual(v1);
  });

  it("keeps them when another admin recorded the same approval first: they are the work's pictures", async () => {
    const { client, removed } = await fakeAdmin({ rpcError: { code: "P0002", message: "no" }, after: approved });
    expect(await decide(client, { artworkId, seen, decision: "approve" })).toEqual({ ok: false, reason: "not_waiting" });
    expect(removed).toEqual([]);
  });

  it("leaves no public pictures for a work whose owner is locked", async () => {
    const { client, removed } = await fakeAdmin({ after: { ...approved, owner: { status: "locked" } } });
    expect(await decide(client, { artworkId, seen, decision: "approve" })).toEqual({
      ok: true,
      code: "abc123",
      ownerLocked: true,
    });
    expect(removed).toEqual(v1);
  });
});

import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { decideEdit } from "./apply";

const artworkId = "10000000-0000-4000-8000-000000000001";
const submittedAt = "2026-12-14T10:00:00.123456+00:00";

type Edit = { status: string; submitted_at: string; original_path: string | null };
type Work = { code: string; status: string; original_path: string | null; image_version: number } & Record<
  "display_path" | "texture_path" | "share_path",
  string | null
> & { process_steps: number; audio_path?: string | null };

const onShow: Work = {
  code: "abc123",
  status: "approved",
  original_path: "u/1/original.png",
  image_version: 1,
  display_path: "abc123/v1/display.webp",
  texture_path: "abc123/v1/texture.webp",
  share_path: "abc123/v1/share.jpg",
  // Two drawing-process photos (QV.4), aligned onto the picture the edit replaces.
  process_steps: 2,
};
const withPicture: Edit = { status: "pending", submitted_at: submittedAt, original_path: "u/1/original-abcdefabcdef.png" };

/** A fake Supabase client acting as an admin: one work on show, its waiting edit, and what the database answers. */
async function fakeAdmin({
  edit = withPicture as Edit | null,
  work = onShow as Work | null,
  rpcError = null as { code: string; message: string } | null,
  uploadError = null as { message: string } | null,
} = {}) {
  const picture = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: "#3366cc" } })
    .png()
    .toBuffer();
  const uploads: string[] = [];
  const downloads: string[] = [];
  const removed: string[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return rpcError ? { data: null, error: rpcError } : { data: work?.code ?? "abc123", error: null };
  });
  const client = {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: table === "artwork_edits" ? edit : work, error: null }),
        }),
      }),
    }),
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => {
          downloads.push(`${bucket}/${path}`);
          return { data: new Blob([new Uint8Array(picture)]), error: null };
        },
        upload: async (path: string) => {
          uploads.push(`${bucket}/${path}`);
          return { data: uploadError ? null : { path }, error: uploadError };
        },
        list: async (folder: string) => ({
          data: uploads
            .filter((p) => p.startsWith(`${bucket}/${folder}/`))
            .map((p) => ({ name: p.split("/").pop(), id: p })),
          error: null,
        }),
        remove: async (paths: string[]) => {
          removed.push(...paths.map((p) => `${bucket}/${p}`));
          return { data: [], error: null };
        },
      }),
    },
    rpc,
  } as unknown as Parameters<typeof decideEdit>[0];
  return { client, uploads, downloads, removed, rpc };
}

describe("decideEdit", () => {
  it("accepts a new picture: the next version's public pictures, the decision, then the old version goes", async () => {
    const { client, uploads, downloads, removed, rpc } = await fakeAdmin();
    expect(await decideEdit(client, { artworkId, submittedAt, decision: "accept" })).toEqual({
      ok: true,
      code: "abc123",
      originals: {
        kind: "replaced",
        newPath: "u/1/original-abcdefabcdef.png",
        oldPath: "u/1/original.png",
        oldProcess: ["u/1/process-1.jpg", "u/1/process-2.jpg"],
      },
    });
    // The process photos are not published with the new picture: they were aligned onto the old one.
    expect(downloads).toEqual(["originals/u/1/original-abcdefabcdef.png"]);
    expect(uploads).toEqual(["artworks/abc123/v2/display.webp", "artworks/abc123/v2/texture.webp", "artworks/abc123/v2/share.jpg"]);
    expect(rpc).toHaveBeenCalledWith("review_artwork_edit", {
      artwork_id: artworkId,
      submitted_at: submittedAt,
      accept: true,
      note: null,
      version: 2,
      display_path: "abc123/v2/display.webp",
      texture_path: "abc123/v2/texture.webp",
      share_path: "abc123/v2/share.jpg",
    });
    expect(removed).toEqual([
      "artworks/abc123/v1/display.webp",
      "artworks/abc123/v1/texture.webp",
      "artworks/abc123/v1/share.jpg",
      "artworks/abc123/v1/process-1.webp",
      "artworks/abc123/v1/process-2.webp",
    ]);
  });

  it("accepts a new picture of a work with the student's recording: it moves to the new version (3D.7)", async () => {
    const { client, uploads, removed } = await fakeAdmin({ work: { ...onShow, process_steps: 0, audio_path: "u/1/voice.webm" } });
    await decideEdit(client, { artworkId, submittedAt, decision: "accept" });
    expect(uploads).toContain("artworks/abc123/v2/voice.webm");
    expect(removed).toContain("artworks/abc123/v1/voice.webm");
  });

  it("accepts new details only: no picture is made or deleted", async () => {
    const { client, uploads, removed, rpc } = await fakeAdmin({ edit: { ...withPicture, original_path: null } });
    expect(await decideEdit(client, { artworkId, submittedAt, decision: "accept" })).toEqual({
      ok: true,
      code: "abc123",
      originals: { kind: "none" },
    });
    expect([uploads, removed]).toEqual([[], []]);
    expect(rpc).toHaveBeenCalledWith("review_artwork_edit", { artwork_id: artworkId, submitted_at: submittedAt, accept: true, note: null });
  });

  it("refuses: the version on show stays, and the refused picture is left for the originals step", async () => {
    const { client, uploads, removed, rpc } = await fakeAdmin();
    const result = await decideEdit(client, { artworkId, submittedAt, decision: "refuse", note: "Ảnh mờ" });
    expect(result).toEqual({ ok: true, code: "abc123", originals: { kind: "dropped", path: "u/1/original-abcdefabcdef.png" } });
    expect([uploads, removed]).toEqual([[], []]);
    expect(rpc).toHaveBeenCalledWith("review_artwork_edit", {
      artwork_id: artworkId,
      submitted_at: submittedAt,
      accept: false,
      note: "Ảnh mờ",
    });
  });

  it("refuses an edit that carries the work's own picture (P1.18): the picture stays", async () => {
    const { client } = await fakeAdmin({ edit: { ...withPicture, original_path: onShow.original_path } });
    const result = await decideEdit(client, { artworkId, submittedAt, decision: "refuse", note: "Sai chính tả" });
    expect(result).toEqual({ ok: true, code: "abc123", originals: { kind: "none" } });
  });

  it.each([
    ["no edit", { edit: null }],
    ["an edit the student replaced", { edit: { ...withPicture, submitted_at: "2026-12-14T11:00:00+00:00" } }],
    ["an edit already refused", { edit: { ...withPicture, status: "rejected" } }],
    ["a work no longer on show", { work: { ...onShow, status: "hidden" } }],
  ])("decides nothing for %s", async (_, setup) => {
    const { client, uploads, rpc } = await fakeAdmin(setup);
    expect(await decideEdit(client, { artworkId, submittedAt, decision: "accept" })).toEqual({ ok: false, reason: "not_waiting" });
    expect(uploads).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("changes nothing when a public picture cannot be saved", async () => {
    const { client, rpc, removed, uploads } = await fakeAdmin({ uploadError: { message: "quota" } });
    const result = await decideEdit(client, { artworkId, submittedAt, decision: "accept" });
    expect(result).toMatchObject({ ok: false, reason: "failed", step: "upload public picture" });
    expect(rpc).not.toHaveBeenCalled();
    // Whatever arrived of the new version goes; the version on show stays.
    expect(removed).toEqual(uploads);
    expect(uploads).toEqual(["artworks/abc123/v2/display.webp"]);
  });

  it.each([
    ["P0002", "not_waiting"],
    ["42501", "not_admin"],
  ])("reads the database's refusal %s, keeping only the old version's pictures", async (code, reason) => {
    const { client, removed, uploads } = await fakeAdmin({ rpcError: { code, message: "no" } });
    expect(await decideEdit(client, { artworkId, submittedAt, decision: "accept" })).toEqual({ ok: false, reason });
    expect(uploads).toHaveLength(3);
    expect(removed).toEqual(uploads);
  });
});

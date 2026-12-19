import { afterEach, describe, expect, it, vi } from "vitest";
import { publicImageUrl, readPublishedRows, type PublishedRow } from "./published";

const URL = "https://example.supabase.co";

function row(overrides: Partial<PublishedRow> = {}): PublishedRow {
  return {
    code: "abc123",
    status: "approved",
    title: "Furina",
    theme: "game",
    medium: "chi-mau",
    fandom: "Genshin Impact",
    description: "Vẽ Furina",
    narration: null,
    artist_name: "Minh Anh",
    artist_code: "k3j9x2",
    image_width: 1600,
    image_height: 1200,
    display_path: "abc123/v1/display.webp",
    texture_path: "abc123/v1/texture.webp",
    share_path: "abc123/v1/share.jpg",
    approved_at: "2026-12-13T08:00:00+00:00",
    description_en: null,
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("publicImageUrl", () => {
  it("links into the public bucket", () => {
    expect(publicImageUrl(`${URL}/`, "abc123/v1/display.webp")).toBe(
      `${URL}/storage/v1/object/public/artworks/abc123/v1/display.webp`,
    );
  });
});

describe("readPublishedRows", () => {
  it("turns an approved row into a work with links to its pictures", () => {
    const { works, gone } = readPublishedRows([row()], URL);
    expect(gone).toEqual([]);
    expect(works).toEqual([
      {
        artistCode: "k3j9x2",
        artwork: {
          code: "abc123",
          title: "Furina",
          theme: "game",
          medium: "chi-mau",
          fandom: "Genshin Impact",
          artistName: "Minh Anh",
          description: "Vẽ Furina",
          imageUrl: `${URL}/storage/v1/object/public/artworks/abc123/v1/display.webp`,
          imageWidth: 1600,
          imageHeight: 1200,
          textureUrl: `${URL}/storage/v1/object/public/artworks/abc123/v1/texture.webp`,
          shareImageUrl: `${URL}/storage/v1/object/public/artworks/abc123/v1/share.jpg`,
          status: "approved",
          createdAt: "2026-12-13T08:00:00.000Z",
        },
      },
    ]);
  });

  it("carries the English description of an imported work (DB.6)", () => {
    const { works } = readPublishedRows([row({ artist_code: null, description_en: "Drawn in pencil" })], URL);
    expect(works[0]).toMatchObject({ artistCode: null, artwork: { descriptionEn: "Drawn in pencil" } });
  });

  it("keeps only the code and status of hidden and removed works", () => {
    const hidden = row({ code: "hid123", status: "hidden", title: null, display_path: null });
    const removed = row({ code: "rem123", status: "removed", title: null, display_path: null });
    expect(readPublishedRows([hidden, removed], URL)).toEqual({
      works: [],
      gone: [
        { code: "hid123", status: "hidden" },
        { code: "rem123", status: "removed" },
      ],
    });
  });

  it("leaves out rows that cannot be shown whole, and any other status", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rows = [
      row({ code: "nopic1", display_path: null }),
      row({ code: "nosiz1", image_width: null }),
      // Any section id the database has is fine (it checks them, DB.11); one that is not an id at all is not.
      row({ code: "theme1", theme: "Phong cảnh" }),
      row({ code: "pend12", status: "pending" }),
      row({ code: "BAD", status: "hidden" }),
    ];
    expect(readPublishedRows(rows, URL)).toEqual({ works: [], gone: [] });
    expect(console.error).toHaveBeenCalledTimes(3);
  });

  it("works without the optional pictures and texts", () => {
    const { works } = readPublishedRows(
      [row({ medium: null, fandom: null, description: null, texture_path: null, share_path: null, artist_code: null })],
      URL,
    );
    expect(works[0].artistCode).toBeNull();
    expect(works[0].artwork.textureUrl).toBeUndefined();
    expect(works[0].artwork.medium).toBeUndefined();
  });

  it("plays a work's drawing-process photos before its picture, from the same version folder (QV.4)", () => {
    const [work] = readPublishedRows([row({ process_steps: 2 })], "https://x.supabase.co").works;
    expect(work.artwork.processFrames).toEqual([
      "https://x.supabase.co/storage/v1/object/public/artworks/abc123/v1/process-1.webp",
      "https://x.supabase.co/storage/v1/object/public/artworks/abc123/v1/process-2.webp",
      "https://x.supabase.co/storage/v1/object/public/artworks/abc123/v1/display.webp",
    ]);
    expect(readPublishedRows([row({ process_steps: 0 })], "https://x.supabase.co").works[0].artwork.processFrames)
      .toBeUndefined();
  });

  it("plays the student's own recording from the same version folder (3D.7)", () => {
    const [work] = readPublishedRows([row({ voice_ext: "m4a" })], "https://x.supabase.co").works;
    expect(work.artwork.audioUrl).toBe("https://x.supabase.co/storage/v1/object/public/artworks/abc123/v1/voice.m4a");
    expect(readPublishedRows([row({ voice_ext: null })], "https://x.supabase.co").works[0].artwork.audioUrl)
      .toBeUndefined();
  });
});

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
    process_steps: null,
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

  it("plays the process photos, then the picture itself, when some were published (QV.4)", () => {
    const { works } = readPublishedRows([row({ process_steps: 2 })], URL);
    const base = `${URL}/storage/v1/object/public/artworks/abc123/v1`;
    expect(works[0].artwork.processFrames).toEqual([
      `${base}/process-1.webp`,
      `${base}/process-2.webp`,
      `${base}/display.webp`,
    ]);
    expect(readPublishedRows([row({ process_steps: 0 })], URL).works[0].artwork.processFrames).toBeUndefined();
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
      row({ code: "theme1", theme: "landscape" }),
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
});

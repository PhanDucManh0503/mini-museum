import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { checkImage } from "./check-image";
import { MIN_PROCESS_SIDE } from "./process";

function picture(width: number, height: number, format: "jpeg" | "png" | "webp" | "gif" = "jpeg") {
  return sharp({ create: { width, height, channels: 3, background: "#c8553d" } })
    .toFormat(format)
    .toBuffer();
}

describe("checkImage", () => {
  it("accepts a JPG, PNG or WebP of the type it claims, and reads its size", async () => {
    expect(await checkImage(await picture(1200, 900), "image/jpeg")).toEqual({ ok: true, width: 1200, height: 900 });
    expect(await checkImage(await picture(800, 1000, "png"), "image/png")).toMatchObject({ ok: true });
    expect(await checkImage(await picture(800, 1000, "webp"), "image/webp")).toMatchObject({ ok: true });
  });

  it("refuses a file that is not what it claims, or not a picture at all", async () => {
    expect(await checkImage(await picture(800, 800, "png"), "image/jpeg")).toMatchObject({ ok: false });
    expect(await checkImage(await picture(800, 800, "gif"), "image/png")).toMatchObject({ ok: false });
    expect(await checkImage(new TextEncoder().encode("<svg></svg>"), "image/png")).toMatchObject({ ok: false });
    expect(await checkImage(new Uint8Array(), "image/jpeg")).toMatchObject({ ok: false });
  });

  it("refuses pictures too large or too small to exhibit", async () => {
    expect(await checkImage(await picture(3001, 1000), "image/jpeg")).toMatchObject({ ok: false });
    expect(await checkImage(await picture(1000, 399), "image/jpeg")).toMatchObject({ ok: false });
    expect(await checkImage(await picture(3000, 400), "image/jpeg")).toMatchObject({ ok: true });
  });

  it("accepts a drawing-process photo of the longest and narrowest picture (P1.19)", async () => {
    // 3000 x 400 laid out at PROCESS_FRAME_SIDE.
    const frame = await picture(2000, 267);
    expect(await checkImage(frame, "image/jpeg")).toMatchObject({ ok: false });
    expect(await checkImage(frame, "image/jpeg", MIN_PROCESS_SIDE)).toMatchObject({ ok: true });
    expect(await checkImage(await picture(2000, 200), "image/jpeg", MIN_PROCESS_SIDE)).toMatchObject({ ok: false });
  });

  it("measures a sideways phone photo the way it is shown", async () => {
    const sideways = await sharp(await picture(1200, 800)).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    expect(await checkImage(sideways, "image/jpeg")).toEqual({ ok: true, width: 800, height: 1200 });
  });
});

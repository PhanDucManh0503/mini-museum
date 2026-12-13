import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { THUMB_SIDE, makeThumbnail, thumbPath } from "./thumbnail";

function picture(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "#c8553d" } }).jpeg().toBuffer();
}

describe("makeThumbnail", () => {
  it("shrinks the long side to THUMB_SIDE and keeps the shape", async () => {
    const meta = await sharp(await makeThumbnail(await picture(3000, 2000))).metadata();
    expect(meta).toMatchObject({ format: "webp", width: THUMB_SIDE, height: 320 });
  });

  it("does not enlarge a small picture", async () => {
    const meta = await sharp(await makeThumbnail(await picture(400, 300))).metadata();
    expect(meta).toMatchObject({ width: 400, height: 300 });
  });

  it("turns a sideways phone photo the way it is shown", async () => {
    const sideways = await sharp(await picture(1200, 800)).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const meta = await sharp(await makeThumbnail(sideways)).metadata();
    expect(meta).toMatchObject({ width: 320, height: THUMB_SIDE });
  });
});

describe("thumbPath", () => {
  it("sits next to the original", () => {
    expect(thumbPath("u1/a1/original.png")).toBe("u1/a1/thumb.webp");
  });
});

import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { makeProcessImage, makePublicImages, publicImagePaths, SHARE_HEIGHT, SHARE_WIDTH } from "./images";

function photo(width: number, height: number, orientation?: number) {
  const image = sharp({ create: { width, height, channels: 3, background: "#3366cc" } });
  return (orientation ? image.jpeg().withMetadata({ orientation }) : image.png()).toBuffer();
}

describe("makePublicImages", () => {
  it("makes a 2000 px page picture, a 1024 px texture and a 1200×630 JPG preview", async () => {
    const images = await makePublicImages(await photo(3000, 1500));
    const [display, texture, share] = await Promise.all(
      [images.display, images.texture, images.share].map((b) => sharp(b).metadata()),
    );
    expect([display.format, display.width, display.height]).toEqual(["webp", 2000, 1000]);
    expect([images.width, images.height]).toEqual([2000, 1000]);
    expect([texture.format, texture.width, texture.height]).toEqual(["webp", 1024, 512]);
    expect([share.format, share.width, share.height]).toEqual(["jpeg", SHARE_WIDTH, SHARE_HEIGHT]);
  });

  it("never enlarges a small original", async () => {
    const images = await makePublicImages(await photo(800, 600));
    expect([images.width, images.height]).toEqual([800, 600]);
    expect((await sharp(images.texture).metadata()).width).toBe(800);
  });

  it("turns a phone photo stored sideways the way it was taken", async () => {
    // Stored 1200×800 with EXIF orientation 6: shown 800 wide, 1200 tall.
    const images = await makePublicImages(await photo(1200, 800, 6));
    expect([images.width, images.height]).toEqual([800, 1200]);
  });
});

describe("what a phone adds to a photo", () => {
  /** A photo with where it was taken and on what phone, as phones save them. */
  const located = () =>
    sharp({ create: { width: 1200, height: 800, channels: 3, background: "#3366cc" } })
      .jpeg()
      .withExif({
        IFD0: { Make: "Phone", ImageDescription: "secret" },
        IFD3: { GPSLatitudeRef: "N", GPSLatitude: "10/1 46/1 0/1" },
      })
      .toBuffer();

  it("never reaches the public pictures or process photos", async () => {
    const original = await located();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    const { display, texture, share } = await makePublicImages(original);
    for (const [name, picture] of Object.entries({ display, texture, share, process: await makeProcessImage(original) })) {
      const { exif, xmp, iptc } = await sharp(picture).metadata();
      expect({ name, exif, xmp, iptc }).toEqual({ name });
      expect(picture.includes("secret"), name).toBe(false);
    }
  });
});

describe("publicImagePaths", () => {
  it("puts each version in its own folder", () => {
    expect(publicImagePaths("abc123", 2)).toEqual({
      display: "abc123/v2/display.webp",
      texture: "abc123/v2/texture.webp",
      share: "abc123/v2/share.jpg",
    });
  });
});

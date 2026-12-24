import { beforeAll, describe, expect, it, vi } from "vitest";
import { autoAlign, blankPaper, homography, matchPaper, matchScore, rectQuad, toGray, warp, type Quad } from "./homography";

type Rgb = [number, number, number];
const W = 300;
const H = 200;
const all = rectQuad(0, 0, W, H);
const same = homography(all, all);

/** A sheet of `paper` whose left `drawn` part is covered with `ink`. */
function sheet(paper: Rgb, ink: Rgb, drawn: number): ImageData {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) data.set([...(x < W * drawn ? ink : paper), 255], (y * W + x) * 4);
  }
  return new ImageData(data, W, H);
}

beforeAll(() => {
  // Node has no ImageData.
  vi.stubGlobal(
    "ImageData",
    class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number,
      ) {}
    },
  );
});

describe("warp", () => {
  /** Every pixel has its own colour: red counts columns, green counts rows. */
  function numbered(w: number, h: number): ImageData {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([x, y, 7, 255], (y * w + x) * 4);
    return new ImageData(data, w, h);
  }
  const at = (img: ImageData, x: number, y: number) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)];
  const WHITE: Rgb = [255, 255, 255];

  it("keeps the whole photo as it is, its outermost pixels included (P1.25)", () => {
    const photo = numbered(60, 40);
    const whole = rectQuad(0, 0, 60, 40);
    expect([...warp(photo, 60, 40, homography(whole, whole), WHITE, 0).data]).toEqual([...photo.data]);
  });

  it("leaves no line of paper round a whole photo made bigger or smaller", () => {
    const photo = numbered(60, 40);
    for (const [w, h] of [[150, 100], [33, 22]]) {
      const out = warp(photo, w, h, homography(rectQuad(0, 0, w, h), rectQuad(0, 0, 60, 40)), WHITE, 0);
      for (let x = 0; x < w; x++) for (const y of [0, h - 1]) expect(at(out, x, y)[2]).toBe(7);
      for (let y = 0; y < h; y++) for (const x of [0, w - 1]) expect(at(out, x, y)[2]).toBe(7);
    }
  });

  it("brings the four corners picked to the frame's, and fills what the photo does not show with paper", () => {
    const photo = numbered(60, 40);
    const out = warp(photo, 20, 10, homography(rectQuad(0, 0, 20, 10), rectQuad(10, 5, 20, 10)), WHITE, 0);
    expect([at(out, 0, 0), at(out, 19, 9)]).toEqual([[10, 5, 7], [29, 14, 7]]);
    const past = warp(photo, 20, 10, homography(rectQuad(0, 0, 20, 10), rectQuad(50, 5, 20, 10)), WHITE, 0);
    expect([at(past, 9, 0), at(past, 11, 0)]).toEqual([[59, 5, 7], WHITE]);
  });
});

describe("autoAlign", () => {
  it("finds where the finished picture lies in a tilted photo, from a guess a few pixels off", () => {
    // Soft blobs, nowhere the same: a drawing in small. The photo shows it through four corners that make no rectangle.
    const drawing = new ImageData(new Uint8ClampedArray(W * H * 4), W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = 128 + 60 * Math.sin(x / 23 + y / 41) + 50 * Math.cos(y / 17 - x / 60);
        drawing.data.set([v, v, v, 255], (y * W + x) * 4);
      }
    }
    const corners: Quad = [{ x: 30, y: 24 }, { x: 262, y: 34 }, { x: 270, y: 176 }, { x: 22, y: 168 }];
    const photo = toGray(warp(drawing, W, H, homography(corners, all), [255, 255, 255], 0));
    const target = toGray(drawing);
    const guess = corners.map((p, i) => ({ x: p.x + [4, -5, 3, -4][i], y: p.y + [-3, 4, 5, -4][i] })) as Quad;

    const before = matchScore(photo, target, guess, all, 1);
    const { quad, score } = autoAlign([{ scale: 1, src: photo, target, steps: [4, 2, 1, 0.5], stride: 3 }], guess, all);
    expect(score).toBeGreaterThan(before);
    expect(score).toBeGreaterThan(0.999);
    for (const [i, p] of quad.entries()) expect(Math.hypot(p.x - corners[i].x, p.y - corners[i].y)).toBeLessThan(1.5);
  });
});

describe("blankPaper", () => {
  it("reads the paper's colour whatever the light, however much is drawn", () => {
    expect(blankPaper(sheet([240, 238, 232], [120, 30, 40], 0.1), W, H, same)).toEqual([240, 238, 232]);
    expect(blankPaper(sheet([150, 140, 115], [60, 20, 90], 0.7), W, H, same)).toEqual([150, 140, 115]);
  });

  it("finds none in a covered picture with white highlights, a coloured one or a dark one", () => {
    expect(blankPaper(sheet([250, 250, 250], [120, 30, 40], 0.95), W, H, same)).toBeNull();
    expect(blankPaper(sheet([250, 200, 40], [120, 30, 40], 0.5), W, H, same)).toBeNull();
    expect(blankPaper(sheet([60, 60, 60], [20, 20, 20], 0.5), W, H, same)).toBeNull();
  });
});

describe("matchPaper", () => {
  it("turns a dim step's paper into the finished picture's, without darkening what is drawn (P1.19)", () => {
    const step = sheet([180, 175, 160], [100, 25, 35], 0.2);
    const out = matchPaper(step, blankPaper(step, W, H, same)!, [240, 238, 232]);
    const at = (x: number) => [...out.data.slice(x * 4, x * 4 + 3)];
    expect(at(W - 1)).toEqual([240, 238, 232]);
    expect(at(0)[0]).toBeGreaterThan(100);
  });

  it("follows a darker finished picture's tint, not its darkness", () => {
    const step = sheet([240, 240, 240], [100, 25, 35], 0.2);
    const [r, g, b] = matchPaper(step, [240, 240, 240], [190, 180, 170]).data.slice((W - 1) * 4);
    expect(0.299 * r + 0.587 * g + 0.114 * b).toBeCloseTo(240, -1);
    expect(r).toBeGreaterThan(b);
  });

  it("never brightens a very dark photo out of proportion", () => {
    const step = sheet([100, 100, 100], [50, 50, 50], 0.2);
    expect(matchPaper(step, [100, 100, 100], [250, 250, 250]).data[(W - 1) * 4]).toBe(160);
  });
});

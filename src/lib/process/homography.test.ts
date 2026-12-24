import { beforeAll, describe, expect, it, vi } from "vitest";
import { blankPaper, homography, matchPaper, rectQuad } from "./homography";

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

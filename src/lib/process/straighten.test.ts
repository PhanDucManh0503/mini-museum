import { describe, expect, it } from "vitest";
import type { Gray, Quad } from "./homography";
import type { Pixels } from "./straighten";
import { findPaper, findSheet, otsu, outputSize, quadSize, rotateQuadClockwise, whitenPaper } from "./straighten";

/** A dark photo with a light, tilted sheet: the quad's inside is 220, the rest 60. */
function photo(w: number, h: number, sheet: Quad): Gray {
  const data = new Float32Array(w * h).fill(60);
  const inside = (x: number, y: number) =>
    sheet.every((a, i) => {
      const b = sheet[(i + 1) % 4];
      return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
    });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x + 0.5, y + 0.5)) data[y * w + x] = 220;
  return { data, w, h };
}

/**
 * A colour photo on a brown desk with a tilted sheet, half drawn in dark colours (left) and half blank (right), as a
 * drawing-process photo is part-way through (QV.3).
 */
function halfDrawn(w: number, h: number, sheet: Quad): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  const inside = (x: number, y: number) =>
    sheet.every((a, i) => {
      const b = sheet[(i + 1) % 4];
      return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
    });
  const mid = (sheet[0].x + sheet[1].x) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const colour = !inside(x + 0.5, y + 0.5) ? [92, 68, 48] : x < mid ? [40, 30, 150] : [238, 236, 230];
      data.set([...colour, 255], (y * w + x) * 4);
    }
  }
  return { data, width: w, height: h };
}

describe("findSheet", () => {
  const sheet: Quad = [
    { x: 40, y: 30 },
    { x: 170, y: 45 },
    { x: 160, y: 230 },
    { x: 25, y: 215 },
  ];

  it("finds a half-drawn sheet by the desk around it", () => {
    const img = halfDrawn(200, 260, sheet);
    const found = findSheet(img);
    expect(found).not.toBeNull();
    found!.forEach((p, i) => {
      expect(Math.abs(p.x - sheet[i].x)).toBeLessThan(3);
      expect(Math.abs(p.y - sheet[i].y)).toBeLessThan(3);
    });
  });

  it("gives up when no desk shows around the edge", () => {
    const img = halfDrawn(200, 260, [
      { x: -5, y: -5 },
      { x: 205, y: -5 },
      { x: 205, y: 265 },
      { x: -5, y: 265 },
    ]);
    expect(findSheet(img)).toBeNull();
  });
});

describe("findPaper", () => {
  it("finds the corners of a tilted sheet", () => {
    const sheet: Quad = [
      { x: 40, y: 30 },
      { x: 170, y: 45 },
      { x: 160, y: 230 },
      { x: 25, y: 215 },
    ];
    const found = findPaper(photo(200, 260, sheet));
    expect(found).not.toBeNull();
    found!.forEach((p, i) => {
      expect(Math.abs(p.x - sheet[i].x)).toBeLessThan(3);
      expect(Math.abs(p.y - sheet[i].y)).toBeLessThan(3);
    });
  });

  it("gives up when the paper fills the photo (a scan)", () => {
    const g: Gray = { data: new Float32Array(100 * 100).fill(230), w: 100, h: 100 };
    g.data[0] = 10;
    expect(findPaper(g)).toBeNull();
  });

  it("gives up when the light part is a small spot", () => {
    const sheet: Quad = [
      { x: 10, y: 10 },
      { x: 30, y: 10 },
      { x: 30, y: 30 },
      { x: 10, y: 30 },
    ];
    expect(findPaper(photo(200, 200, sheet))).toBeNull();
  });
});

describe("otsu", () => {
  it("splits two grey levels between them", () => {
    const t = otsu(photo(50, 50, [{ x: 0, y: 0 }, { x: 25, y: 0 }, { x: 25, y: 50 }, { x: 0, y: 50 }]));
    expect(t).toBeGreaterThanOrEqual(60);
    expect(t).toBeLessThan(220);
  });
});

describe("outputSize", () => {
  const q: Quad = [
    { x: 0, y: 0 },
    { x: 1000, y: 0 },
    { x: 1000, y: 1500 },
    { x: 0, y: 1500 },
  ];

  it("keeps the paper's own shape", () => {
    expect(outputSize(q, "paper", 3000)).toEqual({ w: 1000, h: 1500 });
  });

  it("fits a chosen frame, long side as long as the photo's", () => {
    expect(outputSize(q, "a-portrait", 3000)).toEqual({ w: Math.round(1500 / Math.SQRT2), h: 1500 });
    expect(outputSize(q, "a-landscape", 3000)).toEqual({ w: 1500, h: Math.round(1500 / Math.SQRT2) });
    expect(outputSize(q, "square", 3000)).toEqual({ w: 1500, h: 1500 });
  });

  it("never goes past the size limit", () => {
    expect(outputSize(q, "4-3", 600)).toEqual({ w: 600, h: 450 });
  });
});

describe("rotateQuadClockwise", () => {
  it("turns the corners with the picture and keeps them in order", () => {
    // A 100 x 50 picture with a quad on its left half; after turning it is 50 x 100, the quad on the top half.
    const q: Quad = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 50 },
      { x: 0, y: 50 },
    ];
    expect(rotateQuadClockwise(q, 50)).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 50 },
      { x: 0, y: 50 },
    ]);
    const r = rotateQuadClockwise(q, 50);
    expect(quadSize(r)).toEqual(quadSize(q));
  });

  it("maps a point to where it lands", () => {
    const q: Quad = [
      { x: 10, y: 5 },
      { x: 90, y: 5 },
      { x: 90, y: 45 },
      { x: 10, y: 45 },
    ];
    // Top-left of the turned picture is the old bottom-left (10, 45) -> (50 - 45, 10).
    expect(rotateQuadClockwise(q, 50)[0]).toEqual({ x: 5, y: 10 });
  });
});

describe("whitenPaper", () => {
  it("lifts dim paper towards white and keeps a dark line dark", () => {
    const w = 64, h = 64;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        // Paper in shadow on the left (150), lit on the right (200); a black line down the middle.
        const v = x === 32 ? 20 : x < 32 ? 150 : 200;
        data[o] = data[o + 1] = data[o + 2] = v;
        data[o + 3] = 255;
      }
    }
    whitenPaper({ data, width: w, height: h });
    const at = (x: number, y: number) => data[(y * w + x) * 4];
    expect(at(2, 30)).toBeGreaterThan(235);
    expect(at(60, 30)).toBeGreaterThan(235);
    expect(at(32, 30)).toBeLessThan(60);
  });

  it("takes the yellow tint out of the paper", () => {
    const w = 32, h = 32;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set([210, 200, 160, 255], i * 4);
    whitenPaper({ data, width: w, height: h });
    expect(data[0]).toBeGreaterThan(235);
    expect(data[2]).toBeGreaterThan(225);
    expect(Math.abs(data[0] - data[2])).toBeLessThan(20);
  });
});

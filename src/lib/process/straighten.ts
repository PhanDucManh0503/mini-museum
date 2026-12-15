/**
 * Straightening a photo of a drawing before upload: find the sheet of paper, map its four corners onto a frame of the
 * chosen shape, and optionally even out the paper's lighting. Pure math on pixel arrays; the browser part is
 * src/app/(site)/account/artworks/straighten.tsx, the warp itself `warp` in ./homography.
 */
import type { Gray, Pt, Quad } from "./homography";

/** Pixels as in ImageData, without needing the browser class (tests run in Node). */
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

/** Frame shapes the student can pick. `ratio` is width / height; null means "as the paper looks". */
export const FRAMES = [
  { id: "paper", vi: "Theo tờ giấy", en: "As the paper", ratio: null },
  { id: "a-portrait", vi: "Khổ A dọc (A4, A3)", en: "A size, portrait", ratio: 1 / Math.SQRT2 },
  { id: "a-landscape", vi: "Khổ A ngang", en: "A size, landscape", ratio: Math.SQRT2 },
  { id: "square", vi: "Vuông", en: "Square", ratio: 1 },
  { id: "3-4", vi: "3:4 dọc", en: "3:4 portrait", ratio: 3 / 4 },
  { id: "4-3", vi: "4:3 ngang", en: "4:3 landscape", ratio: 4 / 3 },
] as const;
export type FrameId = (typeof FRAMES)[number]["id"];

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Width and height of the quad, each the mean of its two opposite sides. */
export function quadSize(q: Quad) {
  return { w: (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, h: (dist(q[0], q[3]) + dist(q[1], q[2])) / 2 };
}

/**
 * The output size for a frame: its long side is as long as the quad's (no blowing up a small photo), at most
 * `maxSide`, and its shape is the frame's (or the quad's own for "paper").
 */
export function outputSize(q: Quad, frame: FrameId, maxSide: number) {
  const { w, h } = quadSize(q);
  const ratio = FRAMES.find((f) => f.id === frame)?.ratio ?? w / h;
  const long = Math.min(maxSide, Math.max(w, h, 1));
  return ratio >= 1
    ? { w: Math.round(long), h: Math.max(1, Math.round(long / ratio)) }
    : { w: Math.max(1, Math.round(long * ratio)), h: Math.round(long) };
}

/** The quad after the picture under it turns a quarter clockwise (`h`: the picture's height before turning). */
export function rotateQuadClockwise(q: Quad, h: number): Quad {
  const turn = (p: Pt) => ({ x: h - p.y, y: p.x });
  // The old bottom-left corner becomes the new top-left, and so on round.
  return [turn(q[3]), turn(q[0]), turn(q[1]), turn(q[2])];
}

/** Otsu's threshold: the grey level that best splits the picture into a dark and a light group. */
export function otsu(g: Gray): number {
  const hist = new Array(256).fill(0);
  for (const v of g.data) hist[Math.max(0, Math.min(255, v | 0))]++;
  const total = g.data.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let sumB = 0, wB = 0, best = 0, threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * The sheet of paper in a (small) grey photo: the largest light region, by Otsu's threshold, and its four outermost
 * points. Null when there is no clear sheet (a scan, or paper on a light table): then the student places the corners.
 */
export function findPaper(g: Gray): Quad | null {
  const { w, h, data } = g;
  const t = otsu(g);
  const light = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) light[i] = data[i] > t ? 1 : 0;

  // Largest 4-connected light region.
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let bestPixels: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (!light[start] || seen[start]) continue;
    const pixels: number[] = [];
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const i = stack[--top];
      pixels.push(i);
      const x = i % w;
      const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const n of next) {
        if (n < 0 || n >= w * h || !light[n] || seen[n]) continue;
        seen[n] = 1;
        stack[top++] = n;
      }
    }
    if (pixels.length > bestPixels.length) bestPixels = pixels;
  }

  const share = bestPixels.length / (w * h);
  if (share < 0.15 || share > 0.97) return null;
  return cornersOf(bestPixels, w, h);
}

/**
 * The sheet in a (small) colour photo, told apart from the desk around it rather than by being light: the colour most
 * of the photo's edge has is taken as the desk, and the largest region of other colours as the sheet. Finds a sheet
 * that is half drawn in dark colours, where findPaper sees only its blank part (QV.3). Null when the edge has no one
 * colour (no desk showing) or no clear region stands out.
 */
export function findSheet(img: Pixels): Quad | null {
  const { data, width: w, height: h } = img;
  const ring = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const edge: number[][] = [[], [], []];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= ring && x < w - ring && y >= ring && y < h - ring) continue;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) edge[c].push(data[i + c]);
    }
  }
  const desk = edge.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
  const far = (i: number) =>
    Math.hypot(data[i * 4] - desk[0], data[i * 4 + 1] - desk[1], data[i * 4 + 2] - desk[2]) > SHEET_DISTANCE;
  // Most of the edge must be that one colour, or there is no desk to tell the sheet from.
  let deskEdge = 0;
  for (let y = 0; y < h; y++) {
    for (const x of [0, w - 1]) if (!far(y * w + x)) deskEdge++;
  }
  if (deskEdge < h * 2 * 0.6) return null;

  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let bestPixels: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !far(start)) continue;
    const pixels: number[] = [];
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const i = stack[--top];
      pixels.push(i);
      const x = i % w;
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (n < 0 || n >= w * h || seen[n] || !far(n)) continue;
        seen[n] = 1;
        stack[top++] = n;
      }
    }
    if (pixels.length > bestPixels.length) bestPixels = pixels;
  }
  const share = bestPixels.length / (w * h);
  return share < 0.15 || share > 0.97 ? null : cornersOf(bestPixels, w, h);
}

/** How far (in RGB) a pixel's colour must be from the desk's to count as part of the sheet. */
const SHEET_DISTANCE = 48;

/** A region's four corners: its points furthest towards each corner of the photo, a little inside. */
function cornersOf(bestPixels: number[], w: number, h: number): Quad | null {
  // Corners: the region's points furthest towards each corner of the photo.
  let tl = Infinity, br = -Infinity, tr = -Infinity, bl = Infinity;
  const q: Pt[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  for (const i of bestPixels) {
    const x = i % w;
    const y = (i - x) / w;
    if (x + y < tl) [tl, q[0]] = [x + y, { x, y }];
    if (x - y > tr) [tr, q[1]] = [x - y, { x, y }];
    if (x + y > br) [br, q[2]] = [x + y, { x, y }];
    if (x - y < bl) [bl, q[3]] = [x - y, { x, y }];
  }
  // A pixel and a half towards the middle, so no strip of the desk shows along the cut edge.
  const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4 + 0.5;
  const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4 + 0.5;
  const out = q.map((p) => {
    const px = p.x + 0.5, py = p.y + 0.5;
    const d = Math.hypot(cx - px, cy - py) || 1;
    return { x: px + ((cx - px) / d) * 1.5, y: py + ((cy - py) / d) * 1.5 };
  }) as Quad;
  const { w: qw, h: qh } = quadSize(out);
  return qw > w * 0.2 && qh > h * 0.2 ? out : null;
}

/**
 * Makes the paper white and evens out shadows: estimates how bright blank paper is in each part of the picture
 * (the light end of each block, spread to the neighbours so a block filled with colour borrows the paper next to it),
 * then scales every pixel so that paper comes out near white and neutral (no lamp tint). Changes `img` in place.
 */
export function whitenPaper(img: Pixels, target = 248) {
  const { data, width: w, height: h } = img;
  const cells = 16;
  const bw = Math.max(1, Math.ceil(w / cells));
  const bh = Math.max(1, Math.ceil(h / cells));
  const cw = Math.ceil(w / bw);
  const ch = Math.ceil(h / bh);

  // The 90th-percentile brightness of each block.
  const level = new Float32Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      const hist = new Uint32Array(256);
      let n = 0;
      for (let y = cy * bh; y < Math.min(h, (cy + 1) * bh); y += 2) {
        for (let x = cx * bw; x < Math.min(w, (cx + 1) * bw); x += 2) {
          const o = (y * w + x) * 4;
          hist[Math.round(0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2])]++;
          n++;
        }
      }
      let k = 255;
      for (let acc = 0; k > 0 && acc + hist[k] < n * 0.1; k--) acc += hist[k];
      level[cy * cw + cx] = k;
    }
  }
  // Brightest block nearby, then a light blur, so a block of colour does not read as dark paper.
  const spread = new Float32Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x >= 0 && y >= 0 && x < cw && y < ch) m = Math.max(m, level[y * cw + x]);
        }
      }
      spread[cy * cw + cx] = m;
    }
  }
  const paper = new Float32Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x >= 0 && y >= 0 && x < cw && y < ch) {
            s += spread[y * cw + x];
            n++;
          }
        }
      }
      paper[cy * cw + cx] = s / n;
    }
  }

  // Paper level at each pixel: bilinear between block centres.
  const paperAt = (x: number, y: number) => {
    const fy = Math.min(ch - 1, Math.max(0, (y + 0.5) / bh - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(ch - 1, y0 + 1), ty = fy - y0;
    const fx = Math.min(cw - 1, Math.max(0, (x + 0.5) / bw - 0.5));
    const x0 = Math.floor(fx), x1 = Math.min(cw - 1, x0 + 1), tx = fx - x0;
    const top = paper[y0 * cw + x0] + (paper[y0 * cw + x1] - paper[y0 * cw + x0]) * tx;
    const bottom = paper[y1 * cw + x0] + (paper[y1 * cw + x1] - paper[y1 * cw + x0]) * tx;
    return top + (bottom - top) * ty;
  };

  // The paper's tint (yellowish lamp light, say), from pixels about as bright as the paper around them.
  const tint = [0, 0, 0];
  let tn = 0;
  for (let y = 0; y < h; y += 3) {
    for (let x = 0; x < w; x += 3) {
      const o = (y * w + x) * 4;
      if (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2] < paperAt(x, y) * 0.92) continue;
      tint[0] += data[o];
      tint[1] += data[o + 1];
      tint[2] += data[o + 2];
      tn++;
    }
  }
  const grey = (tint[0] + tint[1] + tint[2]) / 3;
  const balance = tint.map((c) => (tn && c ? Math.min(1.2, Math.max(0.85, grey / c)) : 1));

  // Scale each pixel so the paper under it reaches `target`; capped so a dark photo is not blown out.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gain = Math.min(2.2, Math.max(1, target / Math.max(1, paperAt(x, y))));
      const o = (y * w + x) * 4;
      data[o] = data[o] * gain * balance[0];
      data[o + 1] = data[o + 1] * gain * balance[1];
      data[o + 2] = data[o + 2] * gain * balance[2];
    }
  }
}

/**
 * Perspective alignment for "drawing process" photos: maps each progress photo onto the frame of the
 * finished picture, so the steps can cross-fade without the paper jumping around.
 * Pure math on pixel arrays; the browser parts (loading images, canvases) live in the components.
 */

export type Pt = { x: number; y: number };
/** Four points in order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Pt, Pt, Pt, Pt];
/** 3x3 matrix, row-major, last element 1. */
export type Matrix = number[];
export type Gray = { data: Float32Array; w: number; h: number };

export const rectQuad = (x: number, y: number, w: number, h: number): Quad => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

export const scaleQuad = (q: Quad, s: number): Quad => q.map((p) => ({ x: p.x * s, y: p.y * s })) as Quad;

/** The homography that maps each point of `from` onto the matching point of `to`. */
export function homography(from: Quad, to: Quad): Matrix {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...solve(a, b), 1];
}

/** Gaussian elimination with partial pivoting for the 8x8 system above. */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const p = m[col][col];
    if (Math.abs(p) < 1e-12) throw new Error("Bốn điểm thẳng hàng hoặc trùng nhau, không nắn được ảnh.");
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / p;
      if (f !== 0) for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/**
 * Renders the output frame: every output pixel is looked up in the source photo through `outToSrc`
 * (bilinear). Parts of the frame the photo does not show are filled with `paper`, and the photo's own
 * edge is blended into it over `feather` pixels so no hard seam shows.
 */
export function warp(
  src: ImageData,
  outW: number,
  outH: number,
  outToSrc: Matrix,
  paper: [number, number, number],
  feather = 24,
) {
  const [h0, h1, h2, h3, h4, h5, h6, h7] = outToSrc;
  const out = new Uint8ClampedArray(outW * outH * 4);
  const { data, width: sw, height: sh } = src;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const w = h6 * x + h7 * y + 1;
      const u = (h0 * x + h1 * y + h2) / w;
      const v = (h3 * x + h4 * y + h5) / w;
      const o = (y * outW + x) * 4;
      out[o + 3] = 255;
      const edge = Math.min(u, v, sw - 1 - u, sh - 1 - v);
      // The outermost pixels are still the photo: a frame laid on its very edge samples up to one pixel past them.
      if (edge <= -1) {
        out[o] = paper[0];
        out[o + 1] = paper[1];
        out[o + 2] = paper[2];
        continue;
      }
      // Feather only where the photo ends inside the frame, not along the frame's own border.
      const atBorder = x < feather || y < feather || x >= outW - feather || y >= outH - feather;
      const a = atBorder || feather === 0 ? 1 : Math.min(1, Math.max(0, edge / feather));
      const cu = Math.min(sw - 1, Math.max(0, u));
      const cv = Math.min(sh - 1, Math.max(0, v));
      const x0 = Math.min(cu | 0, Math.max(0, sw - 2));
      const y0 = Math.min(cv | 0, Math.max(0, sh - 2));
      const fx = cu - x0;
      const fy = cv - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      for (let c = 0; c < 3; c++) {
        const top = data[i00 + c] + (data[i10 + c] - data[i00 + c]) * fx;
        const bottom = data[i01 + c] + (data[i11 + c] - data[i01 + c]) * fx;
        const value = top + (bottom - top) * fy;
        out[o + c] = paper[c] + (value - paper[c]) * a;
      }
    }
  }
  return new ImageData(out, outW, outH);
}

/** Bounding box of a quad, shrunk by `inset` (fraction of its size) on every side. */
function box(q: Quad, inset: number, w: number, h: number) {
  const xs = q.map((p) => p.x);
  const ys = q.map((p) => p.y);
  const dx = (Math.max(...xs) - Math.min(...xs)) * inset;
  const dy = (Math.max(...ys) - Math.min(...ys)) * inset;
  return {
    x0: Math.max(0, Math.ceil(Math.min(...xs) + dx)),
    x1: Math.min(w - 1, Math.floor(Math.max(...xs) - dx)),
    y0: Math.max(0, Math.ceil(Math.min(...ys) + dy)),
    y1: Math.min(h - 1, Math.floor(Math.max(...ys) - dy)),
  };
}

/**
 * The colour of blank paper in a photo, read from the part of the output frame that the photo shows but
 * that is not drawn yet (outside `dstQuad`): the brighter half of those pixels, so pencil lines don't count.
 */
export function paperColor(src: ImageData, outW: number, outH: number, outToSrc: Matrix, dstQuad: Quad) {
  const drawn = box(dstQuad, 0, outW, outH);
  const [h0, h1, h2, h3, h4, h5, h6, h7] = outToSrc;
  const samples: [number, number, number, number][] = [];
  for (let y = 0; y < outH; y += 6) {
    for (let x = 0; x < outW; x += 6) {
      if (x >= drawn.x0 - 10 && x <= drawn.x1 + 10 && y >= drawn.y0 - 10 && y <= drawn.y1 + 10) continue;
      const w = h6 * x + h7 * y + 1;
      const u = Math.round((h0 * x + h1 * y + h2) / w);
      const v = Math.round((h3 * x + h4 * y + h5) / w);
      if (u < 0 || v < 0 || u >= src.width || v >= src.height) continue;
      const i = (v * src.width + u) * 4;
      const [r, g, b] = [src.data[i], src.data[i + 1], src.data[i + 2]];
      samples.push([r, g, b, r + g + b]);
    }
  }
  if (samples.length < 50) return null;
  samples.sort((a, b) => b[3] - a[3]);
  const top = samples.slice(0, Math.ceil(samples.length / 2));
  return [0, 1, 2].map((c) => Math.round(top.reduce((sum, p) => sum + p[c], 0) / top.length)) as [
    number,
    number,
    number,
  ];
}

/**
 * The colour of the blank paper inside a photo's part of the output frame, or null when hardly any is left. Blank paper
 * is what is about as light as the lightest part and nearly without colour; it must cover a tenth of the frame, so
 * white highlights in a finished drawing do not count.
 */
export function blankPaper(
  src: ImageData,
  outW: number,
  outH: number,
  outToSrc: Matrix,
): [number, number, number] | null {
  const [h0, h1, h2, h3, h4, h5, h6, h7] = outToSrc;
  const samples: { rgb: [number, number, number]; light: number }[] = [];
  const stride = Math.max(1, Math.round(Math.max(outW, outH) / 250));
  for (let y = 0; y < outH; y += stride) {
    for (let x = 0; x < outW; x += stride) {
      const w = h6 * x + h7 * y + 1;
      const u = Math.round((h0 * x + h1 * y + h2) / w);
      const v = Math.round((h3 * x + h4 * y + h5) / w);
      if (u < 0 || v < 0 || u >= src.width || v >= src.height) continue;
      const i = (v * src.width + u) * 4;
      const [r, g, b] = [src.data[i], src.data[i + 1], src.data[i + 2]];
      samples.push({ rgb: [r, g, b], light: 0.299 * r + 0.587 * g + 0.114 * b });
    }
  }
  if (samples.length < 100) return null;
  const lights = samples.map((s) => s.light).sort((a, b) => a - b);
  const lightest = lights[Math.floor(lights.length * 0.97)];
  const paper = samples.filter(({ rgb, light }) => {
    const max = Math.max(...rgb);
    return light >= lightest * 0.8 && max - Math.min(...rgb) <= max * 0.3;
  });
  // Under 90 it is a black or a very dark picture, not paper.
  if (lightest < 90 || paper.length < samples.length * 0.1) return null;
  const middle = (c: number) => paper.map((p) => p.rgb[c]).sort((a, b) => a - b)[paper.length >> 1];
  return [middle(0), middle(1), middle(2)];
}

/**
 * Evens out the light of a photo by its blank paper alone: `from` becomes `to`, black stays black. For a step with
 * paper still showing, where matchColors would be wrong: the average of a half-drawn picture is lighter than the
 * finished one's, and pulling it there darkens the paper and the drawing. When `to` is darker (a finished picture with
 * little paper left, or photographed in less light) only the tint follows it: a step is never made darker.
 */
export function matchPaper(frame: ImageData, from: [number, number, number], to: [number, number, number]): ImageData {
  const light = ([r, g, b]: [number, number, number]) => 0.299 * r + 0.587 * g + 0.114 * b;
  const lift = Math.max(1, light(from) / Math.max(1, light(to)));
  // Capped like matchColors: a very dim photo would otherwise turn noisy.
  const gain = [0, 1, 2].map((c) => Math.min(1.6, Math.max(0.7, (to[c] * lift) / Math.max(1, from[c]))));
  const out = new Uint8ClampedArray(frame.data);
  for (let i = 0; i < out.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = frame.data[i + c] * gain[c];
  return new ImageData(out, frame.width, frame.height);
}

/**
 * Evens out lighting between photos, per colour channel, with a straight line through two anchors:
 * the photo's blank paper becomes `paperTo` (clean paper), and the average of its drawn region
 * (`quad`) moves towards the average of that region in the finished picture.
 */
export function matchColors(
  frame: ImageData,
  reference: ImageData,
  quad: Quad,
  paperFrom: [number, number, number],
  paperTo: [number, number, number],
) {
  const { x0, x1, y0, y1 } = box(quad, 0.03, frame.width, frame.height);
  const gain = [1, 1, 1];
  const offset = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    let n = 0, sf = 0, sr = 0;
    for (let y = y0; y <= y1; y += 2) {
      for (let x = x0; x <= x1; x += 2) {
        const i = (y * frame.width + x) * 4 + c;
        sf += frame.data[i];
        sr += reference.data[i];
        n++;
      }
    }
    const mf = sf / n;
    const mr = sr / n;
    if (n < 100 || Math.abs(paperFrom[c] - mf) < 10) continue;
    // Capped: a dim photo would otherwise get harsh contrast and burnt highlights.
    gain[c] = Math.min(1.6, Math.max(0.7, (paperTo[c] - mr) / (paperFrom[c] - mf)));
    offset[c] = paperTo[c] - gain[c] * paperFrom[c];
  }
  const out = new Uint8ClampedArray(frame.data.length);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = frame.data[i] * gain[0] + offset[0];
    out[i + 1] = frame.data[i + 1] * gain[1] + offset[1];
    out[i + 2] = frame.data[i + 2] * gain[2] + offset[2];
    out[i + 3] = 255;
  }
  return new ImageData(out, frame.width, frame.height);
}

export function toGray(img: ImageData): Gray {
  const { data, width: w, height: h } = img;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return { data: g, w, h };
}

/**
 * How well the photo, mapped through `srcQuad -> dstQuad`, matches the finished picture inside
 * `dstQuad` (normalised cross-correlation, 1 = identical up to brightness and contrast).
 * Both images are given at the same reduced `scale`; quads are in full-size pixels.
 */
export function matchScore(src: Gray, target: Gray, srcQuad: Quad, dstQuad: Quad, scale: number, stride = 1) {
  const m = homography(scaleQuad(dstQuad, scale), scaleQuad(srcQuad, scale));
  // Stay a little inside the region: its edges are where a drawing meets blank paper.
  const { x0, x1, y0, y1 } = box(scaleQuad(dstQuad, scale), 0.03, target.w, target.h);

  let n = 0, st = 0, ss = 0, stt = 0, sss = 0, sts = 0;
  for (let y = y0; y <= y1; y += stride) {
    for (let x = x0; x <= x1; x += stride) {
      const w = m[6] * x + m[7] * y + 1;
      const u = (m[0] * x + m[1] * y + m[2]) / w;
      const v = (m[3] * x + m[4] * y + m[5]) / w;
      if (u < 0 || v < 0 || u >= src.w - 1 || v >= src.h - 1) continue;
      const xi = u | 0;
      const yi = v | 0;
      const fx = u - xi;
      const fy = v - yi;
      const i = yi * src.w + xi;
      const top = src.data[i] + (src.data[i + 1] - src.data[i]) * fx;
      const bottom = src.data[i + src.w] + (src.data[i + src.w + 1] - src.data[i + src.w]) * fx;
      const s = top + (bottom - top) * fy;
      const t = target.data[y * target.w + x];
      n++;
      st += t;
      ss += s;
      stt += t * t;
      sss += s * s;
      sts += t * s;
    }
  }
  if (n < 100) return -1;
  const cov = sts - (st * ss) / n;
  const vt = stt - (st * st) / n;
  const vs = sss - (ss * ss) / n;
  return vt > 0 && vs > 0 ? cov / Math.sqrt(vt * vs) : -1;
}

/**
 * Nudges the four photo points until the photo best matches the finished picture: coarse steps on a
 * small copy first, then sub-pixel steps on a larger one. Needs a starting guess within ~30 px.
 */
export function autoAlign(
  levels: { scale: number; src: Gray; target: Gray; steps: number[]; stride: number }[],
  start: Quad,
  dstQuad: Quad,
): { quad: Quad; score: number } {
  let best = start.map((p) => ({ ...p })) as Quad;
  let bestScore = -1;
  for (const { scale, src, target, steps, stride } of levels) {
    bestScore = matchScore(src, target, best, dstQuad, scale, stride);
    for (const step of steps) {
      for (let sweep = 0, improved = true; improved && sweep < 25; sweep++) {
        improved = false;
        for (let i = 0; i < 4; i++) {
          for (const axis of ["x", "y"] as const) {
            for (const dir of [-1, 1]) {
              const cand = best.map((p) => ({ ...p })) as Quad;
              cand[i][axis] += dir * step;
              const sc = matchScore(src, target, cand, dstQuad, scale, stride);
              if (sc > bestScore + 1e-6) {
                best = cand;
                bestScore = sc;
                improved = true;
              }
            }
          }
        }
      }
    }
  }
  return { quad: best, score: bestScore };
}

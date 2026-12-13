/** Browser-only helpers for the drawing-process tool: image pixels, and exporting the animation. */
import { GIFEncoder, applyPalette, quantize } from "gifenc";
import { toGray, type Gray } from "./homography";
import { END_HOLD_MS, FADE_MS, HOLD_MS, frameAt, totalMs } from "./timeline";

/** `crossOrigin`: for a picture on another site (a storage link) whose pixels are read, which then needs CORS. */
export function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Không tải được ảnh ${src}`));
    img.src = src;
  });
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ canvas.");
  return { c, ctx };
}

const pixelCache = new WeakMap<HTMLImageElement, ImageData>();
export function imagePixels(img: HTMLImageElement): ImageData {
  const hit = pixelCache.get(img);
  if (hit) return hit;
  const { ctx } = canvas(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.naturalWidth, img.naturalHeight);
  pixelCache.set(img, data);
  return data;
}

const grayCache = new WeakMap<HTMLImageElement, Map<number, Gray>>();
/** Grayscale copy at `scale`, smoothed by the browser's downscaling (good for matching). */
export function imageGray(img: HTMLImageElement, scale: number): Gray {
  const byScale = grayCache.get(img) ?? new Map<number, Gray>();
  grayCache.set(img, byScale);
  const hit = byScale.get(scale);
  if (hit) return hit;
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const { ctx } = canvas(w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  const gray = toGray(ctx.getImageData(0, 0, w, h));
  byScale.set(scale, gray);
  return gray;
}

/**
 * `img` redrawn at exactly `width`×`height` (a JPEG in memory), for aligning: a phone photo is far bigger than the
 * frames made from it, and reading all its pixels would be slow on a phone. Its `src` is a blob link: revoke it
 * (URL.revokeObjectURL) once the image is no longer shown.
 */
export async function resizedImage(img: HTMLImageElement, width: number, height: number): Promise<HTMLImageElement> {
  const { c, ctx } = canvas(width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("Trình duyệt không xử lý được ảnh này.");
  return loadImage(URL.createObjectURL(blob));
}

export function imageDataToUrl(data: ImageData, quality = 0.9): string {
  const { c, ctx } = canvas(data.width, data.height);
  ctx.putImageData(data, 0, 0);
  return c.toDataURL("image/jpeg", quality);
}

function fitSize(w: number, h: number, maxW: number) {
  const s = Math.min(1, maxW / w);
  // Even sizes: video encoders need them.
  return { w: Math.round((w * s) / 2) * 2, h: Math.round((h * s) / 2) * 2 };
}

function drawAt(ctx: CanvasRenderingContext2D, frames: HTMLImageElement[], t: number, w: number, h: number) {
  const { base, next, alpha } = frameAt(t, frames.length);
  ctx.globalAlpha = 1;
  ctx.drawImage(frames[base], 0, 0, w, h);
  if (next !== null && alpha > 0) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(frames[next], 0, 0, w, h);
    ctx.globalAlpha = 1;
  }
}

/** Records the animation in real time to MP4 when the browser can, otherwise WebM. */
export async function exportVideo(frames: HTMLImageElement[], onProgress: (p: number) => void) {
  const { w, h } = fitSize(frames[0].naturalWidth, frames[0].naturalHeight, 1280);
  const { c, ctx } = canvas(w, h);
  const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
  if (!type) throw new Error("Trình duyệt này không quay video được, hãy thử Chrome hoặc Safari.");
  const recorder = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));

  const duration = totalMs(frames.length);
  drawAt(ctx, frames, 0, w, h);
  recorder.start();
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = performance.now() - start;
      drawAt(ctx, frames, Math.min(t, duration), w, h);
      onProgress(Math.min(1, t / duration));
      if (t < duration + 150) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  await done;
  return { blob: new Blob(chunks, { type }), ext: type.startsWith("video/mp4") ? "mp4" : "webm" };
}

/** GIF: 256 colours per frame, so smaller and plainer than the video; loops forever. */
export async function exportGif(frames: HTMLImageElement[], onProgress: (p: number) => void) {
  const { w, h } = fitSize(frames[0].naturalWidth, frames[0].naturalHeight, 720);
  const { ctx } = canvas(w, h);
  const fadeSteps = 8;
  const seg = HOLD_MS + FADE_MS;
  // Timestamps to render, with how long each frame stays on screen.
  const plan: { t: number; delay: number }[] = [];
  for (let i = 0; i < frames.length - 1; i++) {
    plan.push({ t: i * seg, delay: HOLD_MS });
    for (let k = 1; k < fadeSteps; k++) plan.push({ t: i * seg + HOLD_MS + (FADE_MS * k) / fadeSteps, delay: FADE_MS / fadeSteps });
  }
  plan.push({ t: (frames.length - 1) * seg, delay: END_HOLD_MS });

  const gif = GIFEncoder();
  for (const [n, { t, delay }] of plan.entries()) {
    drawAt(ctx, frames, t, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay: Math.round(delay) });
    onProgress((n + 1) / plan.length);
    await new Promise((r) => setTimeout(r)); // keep the page responsive
  }
  gif.finish();
  return new Blob([gif.bytes().slice()], { type: "image/gif" });
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

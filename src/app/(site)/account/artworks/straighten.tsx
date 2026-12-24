"use client";

import { Maximize, RotateCcw, RotateCw, ScanLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { QuadEditor } from "@/components/process/quad-editor";
import { T } from "@/components/i18n/t";
import { useT } from "@/components/i18n/use-lang";
import { MAX_IMAGE_SIDE } from "@/lib/artworks/submission";
import { homography, rectQuad, scaleQuad, toGray, warp, type Quad } from "@/lib/process/homography";
import { FRAMES, findPaper, outputSize, rotateQuadClockwise, whitenPaper, type FrameId } from "@/lib/process/straighten";

/**
 * "Căn ảnh": the student turns the photo, drags four dots onto the corners of the sheet, picks a frame shape, and gets
 * the sheet straightened and cut to that frame, optionally with whiter paper. All in the browser; nothing is sent
 * until the form is. The math is in src/lib/process/straighten.ts and homography.ts.
 */

const PREVIEW_SIDE = 720;
const DETECT_SIDE = 320;
const VIEW_SIDE = 1400;
const WHITE: [number, number, number] = [255, 255, 255];

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function context(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas");
  return ctx;
}

/** A copy of `c` whose longer side is at most `side`, and the scale used. */
export function shrunk(c: HTMLCanvasElement, side: number) {
  const s = Math.min(1, side / Math.max(c.width, c.height));
  const out = makeCanvas(Math.max(1, Math.round(c.width * s)), Math.max(1, Math.round(c.height * s)));
  const ctx = context(out);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(c, 0, 0, out.width, out.height);
  return { canvas: out, scale: out.width / c.width };
}

function turnedClockwise(c: HTMLCanvasElement) {
  const out = makeCanvas(c.height, c.width);
  const ctx = context(out);
  ctx.translate(out.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(c, 0, 0);
  return out;
}

export async function loadFile(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("load"));
      i.src = url;
    });
    // Browsers apply the photo's EXIF orientation when drawing it.
    const s = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = makeCanvas(Math.round(img.naturalWidth * s), Math.round(img.naturalHeight * s));
    const ctx = context(c);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The sheet's corners in `c`, or the whole picture when no sheet stands out. */
export function detect(c: HTMLCanvasElement): Quad {
  const small = shrunk(c, DETECT_SIDE);
  const found = findPaper(toGray(pixelsOf(small.canvas)));
  return found ? scaleQuad(found, 1 / small.scale) : rectQuad(0, 0, c.width, c.height);
}

export function pixelsOf(c: HTMLCanvasElement) {
  return context(c).getImageData(0, 0, c.width, c.height);
}

/** The straightened picture from `pixels` at most `side` px long. */
function render(pixels: ImageData, quad: Quad, frame: FrameId, whiten: boolean, side: number) {
  const { w, h } = outputSize(quad, frame, side);
  const out = warp(pixels, w, h, homography(rectQuad(0, 0, w, h), quad), WHITE, 0);
  if (whiten) whitenPaper(out);
  return out;
}

type Work = {
  /** The photo as turned, at most MAX_IMAGE_SIDE. */
  src: HTMLCanvasElement;
  /** A smaller copy's pixels for the live preview, and its scale. */
  small: ImageData;
  smallScale: number;
  /** What the corner editor shows. */
  viewUrl: string;
};

async function prepare(src: HTMLCanvasElement): Promise<Work> {
  const small = shrunk(src, PREVIEW_SIDE * 1.4);
  const view = shrunk(src, VIEW_SIDE).canvas;
  const blob = await new Promise<Blob | null>((r) => view.toBlob(r, "image/jpeg", 0.85));
  const viewUrl = blob ? URL.createObjectURL(blob) : "";
  return { src, small: pixelsOf(small.canvas), smallScale: small.scale, viewUrl };
}

const CHIP =
  "rounded-full border border-ink/15 px-3 py-1.5 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-60";

export function Straightener({
  file,
  onDone,
  onCancel,
}: {
  file: File;
  onDone: (straightened: File) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [work, setWork] = useState<Work | null>(null);
  const [quad, setQuad] = useState<Quad | null>(null);
  const [frame, setFrame] = useState<FrameId>("paper");
  const [whiten, setWhiten] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"open" | "apply" | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let live = true;
    loadFile(file)
      .then(async (src) => {
        const next = await prepare(src);
        if (!live) return URL.revokeObjectURL(next.viewUrl);
        setWork(next);
        setQuad(detect(src));
      })
      .catch(() => live && setError("open"));
    return () => {
      live = false;
    };
  }, [file]);

  // The corner editor's picture: freed when replaced (after turning) or when the tool closes.
  useEffect(() => () => void (work?.viewUrl && URL.revokeObjectURL(work.viewUrl)), [work]);

  // Live preview from the small copy, at most once a frame while a dot is dragged.
  useEffect(() => {
    const c = preview.current;
    if (!work || !quad || !c) return;
    const id = requestAnimationFrame(() => {
      try {
        const img = render(work.small, scaleQuad(quad, work.smallScale), frame, whiten, PREVIEW_SIDE);
        c.width = img.width;
        c.height = img.height;
        context(c).putImageData(img, 0, 0);
      } catch {
        // Corners on one line: keep the last preview until they move apart.
      }
    });
    return () => cancelAnimationFrame(id);
  }, [work, quad, frame, whiten]);

  async function turn(times: 1 | 3) {
    if (!work || !quad) return;
    let src = work.src;
    let q = quad;
    for (let i = 0; i < times; i++) {
      q = rotateQuadClockwise(q, src.height);
      src = turnedClockwise(src);
    }
    setWork(await prepare(src));
    setQuad(q);
  }

  async function apply() {
    if (!work || !quad) return;
    setBusy(true);
    setError(null);
    // Let "Đang căn…" paint before the heavy work.
    await new Promise((r) => setTimeout(r, 30));
    try {
      const img = render(pixelsOf(work.src), quad, frame, whiten, MAX_IMAGE_SIDE);
      const c = makeCanvas(img.width, img.height);
      context(c).putImageData(img, 0, 0);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.92));
      if (!blob) throw new Error("encode");
      const name = `${file.name.replace(/\.[^.]+$/, "") || "tranh"}-da-can.jpg`;
      onDone(new File([blob], name, { type: "image/jpeg" }));
    } catch {
      setError("apply");
    } finally {
      setBusy(false);
    }
  }

  const ready = work && quad;
  const cancel = (
    <button type="button" onClick={onCancel} disabled={busy} className={CHIP}>
      <T vi="Huỷ" en="Cancel" />
    </button>
  );

  return (
    <section
      aria-label={t("Căn ảnh", "Straighten the photo")}
      className="mt-3 rounded-2xl border border-ink/10 bg-white/70 p-4"
    >
      <p className="font-semibold">
        <T vi="Căn ảnh" en="Straighten the photo" />
      </p>
      <p className="mt-1 text-sm text-ink-soft">
        <T
          vi="Kéo 4 chấm vào 4 góc tờ giấy (hoặc phần tranh em muốn giữ). Ảnh được nắn thẳng và cắt vừa khung em chọn."
          en="Drag the four dots onto the corners of the sheet (or the part you want to keep). The photo is straightened and cut to the frame you pick."
        />
      </p>

      {!ready && !error && (
        <p className="mt-3 text-sm text-ink-soft" role="status">
          <T vi="Đang mở ảnh…" en="Opening the picture…" />
        </p>
      )}

      {ready && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={CHIP} onClick={() => turn(3)}>
              <RotateCcw aria-hidden className="mr-1 inline size-4" />
              <T vi="Xoay trái" en="Turn left" />
            </button>
            <button type="button" className={CHIP} onClick={() => turn(1)}>
              <RotateCw aria-hidden className="mr-1 inline size-4" />
              <T vi="Xoay phải" en="Turn right" />
            </button>
            <button type="button" className={CHIP} onClick={() => setQuad(detect(work.src))}>
              <ScanLine aria-hidden className="mr-1 inline size-4" />
              <T vi="Tự tìm mép giấy" en="Find the paper" />
            </button>
            <button
              type="button"
              className={CHIP}
              onClick={() => setQuad(rectQuad(0, 0, work.src.width, work.src.height))}
            >
              <Maximize aria-hidden className="mr-1 inline size-4" />
              <T vi="Lấy cả ảnh" en="Whole photo" />
            </button>
          </div>

          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <T vi="Ảnh gốc" en="Original" />
              </p>
              <div className="mx-auto max-w-sm">
                <QuadEditor
                  width={work.src.width}
                  height={work.src.height}
                  quad={quad}
                  onChange={setQuad}
                  onCommit={setQuad}
                  label={t("Căn ảnh", "Straighten")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local copy of the picked file */}
                  <img src={work.viewUrl} alt="" className="block size-full rounded-lg" draggable={false} />
                </QuadEditor>
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <T vi="Sau khi căn" en="Straightened" />
              </p>
              <canvas
                ref={preview}
                role="img"
                aria-label={t("Xem trước ảnh đã căn", "Preview of the straightened photo")}
                className="mx-auto block max-h-64 max-w-full rounded-lg sm:max-h-96 border border-ink/10 bg-white shadow-sm"
              />
            </div>
          </div>

          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">
              <T vi="Khung ảnh" en="Frame" />
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {FRAMES.map((f) => (
                <label key={f.id} className="cursor-pointer">
                  <input
                    type="radio"
                    name="straighten-frame"
                    value={f.id}
                    checked={frame === f.id}
                    onChange={() => setFrame(f.id)}
                    className="peer sr-only"
                  />
                  <span className="block rounded-full border-2 border-ink/10 px-3 py-1.5 text-sm peer-checked:border-accent peer-checked:font-semibold peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                    <T vi={f.vi} en={f.en} />
                  </span>
                </label>
              ))}
            </div>
            {frame !== "paper" && (
              <p className="mt-2 text-xs text-ink-soft">
                <T
                  vi="Phần trong 4 chấm được kéo cho vừa khung. Tranh trông bị méo thì chọn khung khác hoặc “Theo tờ giấy”."
                  en="The part inside the four dots is stretched to fill the frame. If the drawing looks squashed, pick another frame or “As the paper”."
                />
              </p>
            )}
          </fieldset>

          <label className="mt-3 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={whiten}
              onChange={(e) => setWhiten(e.target.checked)}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              <T
                vi="Làm trắng giấy (cho ảnh chụp tối hoặc có bóng). Màu tranh có thể sáng hơn một chút."
                en="Whiten the paper (for dark or shadowed photos). Colours may come out a little lighter."
              />
            </span>
          </label>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={apply}
              disabled={busy}
              className="rounded-full bg-accent px-5 py-2 font-semibold text-white disabled:opacity-60"
            >
              {busy ? <T vi="Đang căn…" en="Straightening…" /> : <T vi="Dùng ảnh đã căn" en="Use this" />}
            </button>
            {cancel}
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error === "open" ? (
            <T vi="Không mở được ảnh này." en="Could not open this picture." />
          ) : (
            <T
              vi="Không căn được. Em kéo 4 chấm ra xa nhau hơn rồi thử lại."
              en="Could not straighten. Spread the four dots apart and try again."
            />
          )}
        </p>
      )}
      {/* Still opening, or it cannot be opened: the way back to the picture as it was picked. */}
      {!ready && <div className="mt-3">{cancel}</div>}
    </section>
  );
}

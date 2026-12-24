"use client";

import { ArrowDown, ArrowUp, Crop, Trash2, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ProcessViewer } from "@/components/process/process-viewer";
import { QuadEditor } from "@/components/process/quad-editor";
import { T } from "@/components/i18n/t";
import { useT } from "@/components/i18n/use-lang";
import { MAX_PROCESS_STEPS, PROCESS_FRAME_SIDE, PROCESS_TYPE } from "@/lib/artworks/process";
import { IMAGE_TYPES } from "@/lib/artworks/submission";
import {
  autoAlign,
  blankPaper,
  homography,
  matchColors,
  matchPaper,
  rectQuad,
  scaleQuad,
  toGray,
  warp,
  type Quad,
} from "@/lib/process/homography";
import { findSheet } from "@/lib/process/straighten";
import { context, detect, loadFile, makeCanvas, pixelsOf, shrunk } from "../straighten";

/**
 * "Ảnh quá trình vẽ" (docs/PLAN.md, QV.3, QV.6): optional photos taken while drawing, in order. Each is laid onto the
 * finished picture's frame in the browser, as /lab/process does: the sheet's corners are found, then fitted closer
 * ("Tự căn khớp"); the student can drag them. Blank paper is evened out and the colours matched to the finished
 * picture. What the form uploads are these aligned copies, all of the finished picture's shape (QV.4).
 */

/** Clean paper: what blank paper in the photos becomes when the finished picture shows none to match. */
const PAPER: [number, number, number] = [246, 244, 238];
const VIEW_SIDE = 1200;
const DETECT_SIDE = 320;

type Rgb = [number, number, number];
type Target = {
  file: File;
  canvas: HTMLCanvasElement;
  pixels: ImageData;
  /** The colour of its own blank paper: the photos' paper is matched to it. */
  paper: Rgb;
  url: string;
};
type Step = {
  id: number;
  photo: HTMLCanvasElement;
  /** What the corner editor shows. */
  viewUrl: string;
  quad: Quad;
  /** The aligned copy, once made, and the finished picture it was laid onto; null when it could not be made. */
  frame: { blob: Blob; url: string; onto: File } | null;
};

/** At most `side` px long, so phones do not run out of memory on 12-megapixel photos. */
async function openPhoto(file: File, side: number) {
  const full = await loadFile(file);
  return full.width > side || full.height > side ? shrunk(full, side).canvas : full;
}

function encode(c: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), PROCESS_TYPE, quality));
}

/** The canvas at `scale`, in grey, for auto-align: its coordinates times `scale` are the photo's. */
function grayAt(c: HTMLCanvasElement, scale: number) {
  const out = makeCanvas(Math.max(1, Math.round(c.width * scale)), Math.max(1, Math.round(c.height * scale)));
  const ctx = context(out);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(c, 0, 0, out.width, out.height);
  return toGray(pixelsOf(out));
}

/** The photo laid onto the finished picture's frame, as a JPEG of the same size. */
async function align(photo: HTMLCanvasElement, quad: Quad, target: Target) {
  const { width: w, height: h } = target.canvas;
  const dst = rectQuad(0, 0, w, h);
  const m = homography(dst, quad); // picture pixel -> photo pixel
  const pixels = pixelsOf(photo);
  const paper = blankPaper(pixels, w, h, m);
  // With no paper left the step is about as covered as the finished picture, so their averages can be matched.
  const frame = paper
    ? matchPaper(warp(pixels, w, h, m, paper), paper, target.paper)
    : matchColors(warp(pixels, w, h, m, PAPER), target.pixels, dst, PAPER, PAPER);
  const out = makeCanvas(w, h);
  context(out).putImageData(frame, 0, 0);
  const blob = await encode(out, 0.88);
  return { blob, url: URL.createObjectURL(blob), onto: target.file };
}

/** Moves the corners closer to where the photo matches the finished picture, and says how well it then does. */
function fit(photo: HTMLCanvasElement, quad: Quad, target: Target) {
  const dst = rectQuad(0, 0, target.canvas.width, target.canvas.height);
  const levels = [
    { scale: 0.25, steps: [16, 8, 4, 2], stride: 1 },
    { scale: 0.5, steps: [1, 0.5], stride: 2 },
  ].map((l) => ({ ...l, src: grayAt(photo, l.scale), target: grayAt(target.canvas, l.scale) }));
  return autoAlign(levels, quad, dst);
}

/**
 * Where the drawing is in a new photo: the sheet found two ways (its light paper, and what is not the desk around
 * it, which also finds a sheet half drawn in dark colours), each fitted to the finished picture; the better kept.
 * The match score only compares guesses on one photo: how high a right fit scores depends on how much is drawn (a
 * half-blank step scores lower than a wrong fit of a finished one), so it cannot tell the student a step is off.
 * `before` is where the student or an earlier fit had put the corners: one more guess, right when only the picture's
 * file changed and not its framing.
 */
function place(photo: HTMLCanvasElement, target: Target, before?: Quad): Quad {
  const small = shrunk(photo, DETECT_SIDE);
  const bySheet = findSheet(pixelsOf(small.canvas));
  const sheet = bySheet ? [scaleQuad(bySheet, 1 / small.scale)] : [];
  const guesses = [...(before ? [before] : []), detect(photo), ...sheet];
  let best: { quad: Quad; score: number | null } = { quad: guesses[0], score: null };
  for (const guess of guesses) {
    try {
      const fitted = fit(photo, guess, target);
      if (best.score === null || fitted.score > best.score) best = fitted;
    } catch {
      // Corners on one line or a blank photo: try the other guess; the student can drag them.
    }
  }
  return best.quad;
}

const CANNOT_ALIGN = [
  "Có ảnh chưa nắn được. Em bấm nút cắt dưới ảnh đó, kéo 4 chấm ra xa nhau hơn, hoặc bỏ ảnh đó.",
  "A photo could not be aligned. Press the crop button under it and spread the dots apart, or remove it.",
] as const;
const pause = () => new Promise((r) => setTimeout(r, 30));
const CHIP =
  "inline-flex items-center gap-1 rounded-full border border-ink/15 px-3 py-1.5 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-50";

export function ProcessSteps({
  picture,
  opening = false,
  onChange,
}: {
  /** The finished picture as the form will send it (straightened or not), or null before one is picked. */
  picture: File | null;
  /** The picture is on its way (the edit form fetches the current one), so there is none to pick. */
  opening?: boolean;
  /** The aligned copies in order, or null while some are still being made. */
  onChange: (frames: Blob[] | null) => void;
}) {
  const t = useT();
  const [target, setTarget] = useState<Target | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(1);
  const input = useRef<HTMLInputElement>(null);
  // The picture removed or changed: until the new one is open, nothing is aligned onto the old one.
  const current = picture && target?.file === picture ? target : null;
  // Read by the effects below without making them run again when the language changes.
  const tRef = useRef(t);
  const stepsRef = useRef(steps);
  useEffect(() => {
    tRef.current = t;
  });

  useEffect(() => {
    stepsRef.current = steps;
    // A copy laid onto the picture before this one is not ready either.
    const ready = !busy && steps.every((s) => s.frame && s.frame.onto === picture);
    onChange(ready ? steps.map((s) => s.frame!.blob) : null);
  }, [steps, busy, picture, onChange]);

  // The finished picture, at the size the aligned copies are made: the display picture's.
  useEffect(() => {
    if (!picture) return;
    let live = true;
    openPhoto(picture, PROCESS_FRAME_SIDE)
      .then((canvas) => {
        if (!live) return;
        const pixels = pixelsOf(canvas);
        const { width: w, height: h } = canvas;
        const all = rectQuad(0, 0, w, h);
        const paper = blankPaper(pixels, w, h, homography(all, all)) ?? PAPER;
        setError(null);
        setTarget({ file: picture, canvas, pixels, paper, url: URL.createObjectURL(picture) });
      })
      .catch(() => live && setError(tRef.current("Không mở được ảnh bức tranh.", "Could not open the picture.")));
    return () => {
      live = false;
    };
  }, [picture]);
  useEffect(() => () => void (target && URL.revokeObjectURL(target.url)), [target]);

  // A new finished picture (picked again, or straightened): every photo is placed on it again, since its framing may
  // differ. Photos still being added when it changed come here too, once they are in the list.
  const stale = !!current && steps.some((s) => s.frame && s.frame.onto !== current.file);
  useEffect(() => {
    if (!target || !stale) return;
    let live = true;
    (async () => {
      setBusy(tRef.current("Đang nắn ảnh quá trình…", "Aligning the process photos…"));
      setError(null);
      const again = new Map<number, Step>();
      for (const s of stepsRef.current) {
        if (!s.frame || s.frame.onto === target.file) continue;
        await pause();
        if (!live) return;
        const quad = place(s.photo, target, s.quad);
        const frame = await align(s.photo, quad, target).catch(() => null);
        again.set(s.id, { ...s, quad, frame });
      }
      if (!live) return;
      for (const s of stepsRef.current) if (again.has(s.id) && s.frame) URL.revokeObjectURL(s.frame.url);
      if ([...again.values()].some((s) => !s.frame)) setError(tRef.current(...CANNOT_ALIGN));
      setSteps((all) => all.map((s) => again.get(s.id) ?? s));
      setBusy(null);
    })();
    return () => {
      live = false;
    };
  }, [target, stale]);

  async function add(files: FileList | null) {
    if (!files || !current) return;
    const target = current;
    setError(null);
    const room = MAX_PROCESS_STEPS - steps.length;
    const picked = [...files].filter((f) => f.type in IMAGE_TYPES);
    if (picked.length < files.length) {
      setError(t("Chỉ nhận ảnh JPG, PNG hoặc WebP.", "Only JPG, PNG or WebP photos are accepted."));
    }
    if (picked.length > room) {
      setError(t(`Tối đa ${MAX_PROCESS_STEPS} ảnh quá trình.`, `At most ${MAX_PROCESS_STEPS} process photos.`));
    }
    const added: Step[] = [];
    for (const [i, file] of picked.slice(0, room).entries()) {
      setBusy(t(`Đang nắn ảnh ${i + 1}/${Math.min(picked.length, room)}…`, `Aligning photo ${i + 1}…`));
      await pause();
      try {
        const photo = await openPhoto(file, PROCESS_FRAME_SIDE);
        const view = shrunk(photo, VIEW_SIDE).canvas;
        const viewUrl = URL.createObjectURL(await encode(view, 0.85));
        const quad = place(photo, target);
        added.push({ id: nextId.current++, photo, viewUrl, quad, frame: await align(photo, quad, target) });
      } catch {
        setError(t("Có ảnh không mở được, em thử ảnh khác nhé.", "A photo could not be opened; try another."));
      }
    }
    setSteps((s) => [...s, ...added]);
    setBusy(null);
    if (input.current) input.current.value = "";
  }

  async function redo(id: number, quad: Quad, refit: boolean) {
    const step = steps.find((s) => s.id === id);
    if (!step || !current) return;
    const target = current;
    setError(null);
    setBusy(t("Đang nắn lại…", "Aligning again…"));
    await pause();
    try {
      const q = refit ? fit(step.photo, quad, target).quad : quad;
      const frame = await align(step.photo, q, target);
      if (step.frame) URL.revokeObjectURL(step.frame.url);
      setSteps((all) => all.map((s) => (s.id === id ? { ...s, quad: q, frame } : s)));
    } catch {
      setError(t(...CANNOT_ALIGN));
    } finally {
      setBusy(null);
    }
  }

  function move(index: number, by: -1 | 1) {
    setSteps((all) => {
      const next = [...all];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  }

  function remove(id: number) {
    const step = steps.find((s) => s.id === id);
    if (step) {
      URL.revokeObjectURL(step.viewUrl);
      if (step.frame) URL.revokeObjectURL(step.frame.url);
    }
    if (editing === id) setEditing(null);
    setSteps((all) => all.filter((s) => s.id !== id));
  }

  const editStep = steps.find((s) => s.id === editing);
  const ready = current && steps.length > 0 && steps.every((s) => s.frame?.onto === current.file) && !busy;

  return (
    <section aria-labelledby="process-heading" className="rounded-2xl border border-ink/10 bg-white/50 p-4">
      <h2 id="process-heading" className="font-semibold">
        <T vi="Ảnh quá trình vẽ" en="Drawing process photos" />{" "}
        <span className="font-normal text-ink-soft">
          <T vi="(không bắt buộc)" en="(optional)" />
        </span>
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        <T
          vi={`Có ảnh chụp lúc đang vẽ thì thêm vào (tối đa ${MAX_PROCESS_STEPS} ảnh, theo thứ tự từ nét chì đến lúc gần xong): người xem sẽ thấy tranh hiện dần từng bước, và thầy cô có thêm bằng chứng em tự vẽ.`}
          en={`Add photos taken while drawing (up to ${MAX_PROCESS_STEPS}, in order from the first lines to nearly done): visitors see the picture appear step by step, and your teacher sees you drew it.`}
        />
      </p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-semibold">
          <T vi="Cách chụp để ảnh tự khớp" en="How to take them so they line up by themselves" />
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-soft">
          <li>
            <T vi="Chụp thẳng từ trên xuống, điện thoại song song với tờ giấy." en="Shoot straight down, the phone level with the sheet." />
          </li>
          <li>
            <T vi="Lấy đủ cả tờ giấy trong ảnh, để lộ một chút mặt bàn quanh mép." en="Get the whole sheet in, with a little of the desk around it." />
          </li>
          <li>
            <T vi="Mỗi lần chụp ở cùng một chỗ, cùng ánh sáng; không bật đèn flash." en="Same place and light each time; no flash." />
          </li>
          <li>
            <T vi="Đừng để tay, bút hay bóng đổ che lên tranh." en="Keep hands, pens and shadows off the drawing." />
          </li>
        </ul>
      </details>

      {!current ? (
        (!picture || !error) && (
          <p role="status" className="mt-3 text-sm text-ink-soft">
            {picture || opening ? (
              <T vi="Đang mở ảnh bức tranh…" en="Opening the picture of your drawing…" />
            ) : (
              <T vi="Chọn ảnh bức tranh ở trên trước." en="Pick the picture of your drawing above first." />
            )}
          </p>
        )
      ) : (
        <>
          {steps.length > 0 && (
            <ol className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.id} className="rounded-xl border border-ink/10 bg-white p-2">
                  <div className="overflow-hidden rounded-lg bg-wall-deep" style={{ aspectRatio: `${current.canvas.width} / ${current.canvas.height}` }}>
                    {s.frame && (
                      // eslint-disable-next-line @next/next/no-img-element -- made in the browser, not uploaded yet
                      <img
                        src={s.frame.url}
                        alt={t(`Bước ${i + 1} đã nắn`, `Step ${i + 1}, aligned`)}
                        className="size-full object-cover"
                      />
                    )}
                  </div>
                  <p className="mt-1 text-xs font-semibold">
                    <T vi={`Bước ${i + 1}`} en={`Step ${i + 1}`} />
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <button
                      type="button"
                      className={CHIP}
                      disabled={i === 0 || !!busy}
                      onClick={() => move(i, -1)}
                      aria-label={t(`Đưa bước ${i + 1} lên trước`, `Move step ${i + 1} earlier`)}
                    >
                      <ArrowUp aria-hidden className="size-4" />
                    </button>
                    <button
                      type="button"
                      className={CHIP}
                      disabled={i === steps.length - 1 || !!busy}
                      onClick={() => move(i, 1)}
                      aria-label={t(`Đưa bước ${i + 1} ra sau`, `Move step ${i + 1} later`)}
                    >
                      <ArrowDown aria-hidden className="size-4" />
                    </button>
                    <button
                      type="button"
                      className={CHIP}
                      disabled={!!busy}
                      onClick={() => setEditing(editing === s.id ? null : s.id)}
                      aria-expanded={editing === s.id}
                      aria-label={t(`Chỉnh góc bước ${i + 1}`, `Adjust corners of step ${i + 1}`)}
                    >
                      <Crop aria-hidden className="size-4" />
                    </button>
                    <button
                      type="button"
                      className={CHIP}
                      disabled={!!busy}
                      onClick={() => remove(s.id)}
                      aria-label={t(`Bỏ bước ${i + 1}`, `Remove step ${i + 1}`)}
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}

          {editStep && (
            <div className="mt-3 rounded-xl border border-ink/10 bg-white p-3">
              <p className="text-sm text-ink-soft">
                <T
                  vi="Kéo 4 chấm vào 4 góc phần tranh, khớp với ảnh bức tranh em đã chọn ở trên, rồi bấm “Tự căn khớp”."
                  en="Drag the four dots onto the corners of the drawing, as in your picture above, then press “Fit”."
                />
              </p>
              <div className="mx-auto mt-2 max-w-sm">
                <QuadEditor
                  width={editStep.photo.width}
                  height={editStep.photo.height}
                  quad={editStep.quad}
                  onChange={(q) => setSteps((all) => all.map((s) => (s.id === editStep.id ? { ...s, quad: q } : s)))}
                  onCommit={(q) => void redo(editStep.id, q, false)}
                  label={t("Góc ảnh quá trình", "Process photo corners")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local copy of the picked photo */}
                  <img src={editStep.viewUrl} alt="" className="block size-full rounded-lg" draggable={false} />
                </QuadEditor>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={CHIP} disabled={!!busy} onClick={() => void redo(editStep.id, editStep.quad, true)}>
                  <Wand2 aria-hidden className="size-4" />
                  <T vi="Tự căn khớp" en="Fit" />
                </button>
                <button type="button" className={CHIP} onClick={() => setEditing(null)}>
                  <T vi="Xong" en="Done" />
                </button>
              </div>
            </div>
          )}

          {steps.length < MAX_PROCESS_STEPS && (
            <label className="mt-3 block text-sm">
              <span className="font-semibold">
                <T vi="Thêm ảnh quá trình" en="Add process photos" />
              </span>
              <input
                ref={input}
                type="file"
                multiple
                accept={Object.keys(IMAGE_TYPES).join(",")}
                disabled={!!busy}
                onChange={(e) => void add(e.target.files)}
                className="mt-1 block w-full file:mr-3 file:rounded-full file:border-0 file:bg-wall-deep file:px-4 file:py-2 file:font-semibold"
              />
            </label>
          )}

          {busy && (
            <p role="status" className="mt-2 text-sm text-ink-soft">
              {busy}
            </p>
          )}

          {ready && (
            <div className="mx-auto mt-4 max-w-sm">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <T vi="Xem trước" en="Preview" />
              </p>
              <p className="mb-2 text-xs text-ink-soft">
                <T
                  vi="Bước nào bị lệch hay méo so với tranh hoàn chỉnh thì bấm nút cắt dưới ảnh đó để chỉnh 4 góc."
                  en="If a step looks shifted or bent against the finished picture, press the crop button under it to adjust the corners."
                />
              </p>
              <ProcessViewer
                frames={[...steps.map((s) => s.frame!.url), current.url]}
                width={current.canvas.width}
                height={current.canvas.height}
                title={t("Tranh của em", "Your drawing")}
              />
            </div>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

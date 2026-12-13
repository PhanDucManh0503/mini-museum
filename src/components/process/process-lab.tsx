"use client";

import { useEffect, useState } from "react";
import { Download, Film, ImageIcon, RotateCcw, Wand2 } from "lucide-react";
import { ProcessViewer } from "@/components/process/process-viewer";
import { QuadEditor } from "@/components/process/quad-editor";
import {
  download,
  exportGif,
  exportVideo,
  imageDataToUrl,
  imageGray,
  imagePixels,
  loadImage,
} from "@/lib/process/browser";
import {
  autoAlign,
  homography,
  matchColors,
  matchScore,
  paperColor,
  warp,
  type Quad,
} from "@/lib/process/homography";

export type ProcessStep = {
  src: string;
  label: string;
  /** Where the matching region is in this photo. */
  srcQuad: Quad;
  /** Where that region is in the finished picture (the output frame). */
  dstQuad: Quad;
};

/** Clean sketchbook paper: blank paper in every photo is shifted to this colour. */
const PAPER: [number, number, number] = [246, 244, 238];
const SCORE_SCALE = 0.25;

/**
 * Prototype tool: aligns progress photos of one drawing onto the finished picture, plays the result
 * and exports it as a video or GIF. In the product, the same steps would run in the upload form.
 */
export function ProcessLab({ steps: initial, title }: { steps: ProcessStep[]; title: string }) {
  const [steps, setSteps] = useState(initial);
  const [images, setImages] = useState<HTMLImageElement[] | null>(null);
  const [frames, setFrames] = useState<(string | null)[]>(() => initial.map(() => null));
  const [scores, setScores] = useState<(number | null)[]>(() => initial.map(() => null));
  const [active, setActive] = useState(0);
  const [overlay, setOverlay] = useState(0.6);
  const [busy, setBusy] = useState<string | null>("Đang tải ảnh…");
  const [error, setError] = useState<string | null>(null);

  const last = initial.length - 1;
  const out = images ? { w: images[last].naturalWidth, h: images[last].naturalHeight } : null;

  /** Warps step `i` with `step`'s points and scores how well it matches the finished picture. */
  const renderStep = (imgs: HTMLImageElement[], i: number, step: ProcessStep) => {
    const final = imgs[last];
    const { naturalWidth: w, naturalHeight: h } = final;
    const m = homography(step.dstQuad, step.srcQuad); // output pixel -> photo pixel
    const photo = imagePixels(imgs[i]);
    const paper = paperColor(photo, w, h, m, step.dstQuad) ?? PAPER;
    const frame = warp(photo, w, h, m, paper);
    // The finished picture itself is the reference, so it is left as it is.
    const url = imageDataToUrl(
      i === last ? frame : matchColors(frame, imagePixels(final), step.dstQuad, paper, PAPER),
    );
    const score = matchScore(
      imageGray(imgs[i], SCORE_SCALE),
      imageGray(final, SCORE_SCALE),
      step.srcQuad,
      step.dstQuad,
      SCORE_SCALE,
    );
    setFrames((f) => f.map((v, j) => (j === i ? url : v)));
    setScores((s) => s.map((v, j) => (j === i ? score : v)));
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all(initial.map((s) => loadImage(s.src)))
      .then(async (imgs) => {
        if (cancelled) return;
        setImages(imgs);
        for (let i = 0; i < imgs.length; i++) {
          setBusy(`Đang nắn ảnh ${i + 1}/${imgs.length}…`);
          await new Promise((r) => setTimeout(r, 0));
          if (cancelled) return;
          renderStep(imgs, i, initial[i]);
        }
        setBusy(null);
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      cancelled = true;
    };
    // Runs once per set of photos; renderStep only uses setters and its arguments.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const updateStep = (i: number, patch: Partial<ProcessStep>, commit: boolean) => {
    const next = { ...steps[i], ...patch };
    setSteps((s) => s.map((v, j) => (j === i ? next : v)));
    if (commit && images) renderStep(images, i, next);
  };

  const runAutoAlign = async (indexes: number[]) => {
    if (!images) return;
    const final = images[last];
    let current = steps;
    for (const i of indexes) {
      setBusy(`Đang tự căn khớp bước ${i + 1}…`);
      await new Promise((r) => setTimeout(r, 30));
      const levels = [
        { scale: 0.25, steps: [16, 8, 4, 2], stride: 1 },
        { scale: 0.5, steps: [1, 0.5], stride: 2 },
      ].map((l) => ({ ...l, src: imageGray(images[i], l.scale), target: imageGray(final, l.scale) }));
      const { quad } = autoAlign(levels, current[i].srcQuad, current[i].dstQuad);
      const next = { ...current[i], srcQuad: quad };
      current = current.map((v, j) => (j === i ? next : v));
      setSteps(current);
      renderStep(images, i, next);
    }
    setBusy(null);
  };

  const runExport = async (kind: "video" | "gif") => {
    const urls = frames.filter((f): f is string => f !== null);
    if (urls.length !== frames.length) return;
    setError(null);
    try {
      const imgs = await Promise.all(urls.map((u) => loadImage(u)));
      const onProgress = (p: number) =>
        setBusy(`${kind === "video" ? "Đang quay video" : "Đang tạo GIF"}… ${Math.round(p * 100)}%`);
      if (kind === "video") {
        const { blob, ext } = await exportVideo(imgs, onProgress);
        download(blob, `qua-trinh-ve.${ext}`);
      } else {
        download(await exportGif(imgs, onProgress), "qua-trinh-ve.gif");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const ready = out && frames.every(Boolean);
  const step = steps[active];
  const pointsJson = JSON.stringify(
    steps.map((s) => ({
      src: s.src,
      srcQuad: s.srcQuad.map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]),
      dstQuad: s.dstQuad.map((p) => [Math.round(p.x), Math.round(p.y)]),
    })),
  );

  return (
    <div className="space-y-12">
      {error && <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent">{error}</p>}

      <section aria-labelledby="result-heading" className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
        <div>
          <h2 id="result-heading" className="sr-only">
            Kết quả
          </h2>
          {ready ? (
            <ProcessViewer frames={frames as string[]} width={out.w} height={out.h} title={title} />
          ) : (
            <div className="artwork-frame">
              <div className="flex aspect-[4/3] items-center justify-center bg-wall-deep text-sm text-ink-soft">
                {busy ?? "Đang chuẩn bị…"}
              </div>
            </div>
          )}
        </div>
        <div className="space-y-4 text-sm">
          <p className="leading-relaxed text-ink-soft">
            Bốn ảnh chụp ở những góc khác nhau được nắn về cùng khung với tranh hoàn chỉnh, rồi hiện dần từng bước. Chỗ ảnh
            chụp không tới (bước 1, 2 chỉ chụp nửa trái) để trắng như giấy chưa vẽ.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!ready || !!busy}
              onClick={() => runExport("video")}
              className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
            >
              <Film aria-hidden className="size-4" /> Tải video
            </button>
            <button
              type="button"
              disabled={!ready || !!busy}
              onClick={() => runExport("gif")}
              className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-white/70 px-4 py-2 font-semibold hover:bg-white disabled:opacity-50"
            >
              <ImageIcon aria-hidden className="size-4" /> Tải GIF
            </button>
          </div>
          <p className="text-xs text-ink-soft">
            Video giữ đúng màu bút bi. GIF chỉ có 256 màu nên vùng chuyển màu hơi loang, bù lại gửi đâu cũng xem được.
          </p>
          <p aria-live="polite" className="min-h-5 text-xs font-semibold text-accent">
            {busy}
          </p>
        </div>
      </section>

      <section aria-labelledby="align-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="align-heading" className="font-display text-xl font-bold sm:text-2xl">
              Căn ảnh từng bước
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              Kéo 4 góc đỏ trên ảnh chụp vào đúng vùng tranh, hoặc bấm “Tự căn khớp”.
            </p>
          </div>
          <button
            type="button"
            disabled={!images || !!busy}
            onClick={() => runAutoAlign(steps.map((_, i) => i).filter((i) => i !== last))}
            className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-white/70 px-4 py-2 text-sm font-semibold hover:bg-white disabled:opacity-50"
          >
            <Wand2 aria-hidden className="size-4" /> Tự căn tất cả
          </button>
        </div>

        <div role="tablist" aria-label="Các bước" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {steps.map((s, i) => (
            <button
              key={s.src}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={`flex shrink-0 items-center gap-2 rounded-xl border p-1.5 pr-3 text-left text-sm transition ${
                i === active ? "border-accent bg-white shadow-sm" : "border-ink/10 bg-white/50 hover:bg-white"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small preview of a local demo photo */}
              <img src={s.src} alt="" className="size-10 rounded-lg object-cover" />
              <span>
                <span className="block font-semibold">{s.label}</span>
                <span className="block text-xs text-ink-soft tabular-nums">
                  {scores[i] === null ? "…" : `khớp ${Math.round(Math.max(0, scores[i]!) * 100)}%`}
                </span>
              </span>
            </button>
          ))}
        </div>

        {images && out && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">1. Ảnh chụp: kéo 4 góc vào vùng tranh</h3>
              <div className="overflow-hidden rounded-xl bg-ink/5">
                <QuadEditor
                  label="Ảnh chụp"
                  width={images[active].naturalWidth}
                  height={images[active].naturalHeight}
                  quad={step.srcQuad}
                  onChange={(q) => updateStep(active, { srcQuad: q }, false)}
                  onCommit={(q) => updateStep(active, { srcQuad: q }, true)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- local demo photo */}
                  <img src={step.src} alt={`Ảnh chụp ${step.label}`} className="block size-full" draggable={false} />
                </QuadEditor>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!!busy || active === last}
                  onClick={() => runAutoAlign([active])}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-ink/85 disabled:opacity-50"
                >
                  <Wand2 aria-hidden className="size-4" /> Tự căn khớp
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => updateStep(active, { srcQuad: initial[active].srcQuad, dstQuad: initial[active].dstQuad }, true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white/70 px-3.5 py-1.5 text-sm font-semibold hover:bg-white disabled:opacity-50"
                >
                  <RotateCcw aria-hidden className="size-4" /> Đặt lại
                </button>
                {frames[active] && (
                  <a
                    href={frames[active]!}
                    download={`buoc-${active + 1}.jpg`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white/70 px-3.5 py-1.5 text-sm font-semibold hover:bg-white"
                  >
                    <Download aria-hidden className="size-4" /> Ảnh đã nắn
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">2. Kiểm tra: ảnh đã nắn chồng lên tranh hoàn chỉnh</h3>
              <div className="overflow-hidden rounded-xl bg-ink/5">
                <QuadEditor
                  label="Vùng tương ứng trên tranh hoàn chỉnh"
                  width={out.w}
                  height={out.h}
                  quad={step.dstQuad}
                  onChange={(q) => updateStep(active, { dstQuad: q }, false)}
                  onCommit={(q) => updateStep(active, { dstQuad: q }, true)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- local demo photo */}
                  <img src={initial[last].src} alt="" className="block size-full" draggable={false} />
                  {frames[active] && (
                    // eslint-disable-next-line @next/next/no-img-element -- generated in the browser
                    <img
                      src={frames[active]!}
                      alt=""
                      className="absolute inset-0 size-full"
                      style={{ opacity: overlay }}
                      draggable={false}
                    />
                  )}
                </QuadEditor>
              </div>
              <label className="flex items-center gap-3 text-sm">
                <span className="shrink-0 text-ink-soft">Độ trong của ảnh chụp</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={overlay}
                  onChange={(e) => setOverlay(Number(e.target.value))}
                  className="w-full accent-accent"
                />
              </label>
              <p className="text-xs text-ink-soft">
                Khung đỏ bên này là phần đã vẽ xong ở bước này (bước 1 chỉ có ô đầu tiên). Hai ảnh khớp thì nét không bị
                nhân đôi khi kéo thanh trên.
              </p>
            </div>
          </div>
        )}

        <details className="text-xs text-ink-soft">
          <summary className="cursor-pointer">Toạ độ các góc (JSON)</summary>
          <pre data-testid="quads" className="mt-2 overflow-x-auto rounded-lg bg-white/70 p-3">
            {pointsJson}
          </pre>
        </details>
      </section>
    </div>
  );
}

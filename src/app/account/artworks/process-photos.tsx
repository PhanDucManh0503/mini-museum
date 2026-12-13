"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ArrowLeft, ArrowRight, Crop, Trash2, Wand2 } from "lucide-react";
import { ProcessViewer } from "@/components/process/process-viewer";
import { QuadEditor } from "@/components/process/quad-editor";
import { MAX_PROCESS_PHOTOS, PROCESS_TYPE, processFrameSize } from "@/lib/artworks/process";
import { imageDataToUrl, imageGray, imagePixels, loadImage, resizedImage } from "@/lib/process/browser";
import { autoAlign, homography, matchColors, matchScore, rectQuad, warp, type Quad } from "@/lib/process/homography";
import { IMAGE_TYPES } from "@/lib/artworks/submission";
import type { browserSupabase } from "@/lib/supabase/browser";

/**
 * "Ảnh quá trình vẽ" in the posting and edit forms (QV.3): the student adds photos taken while drawing, each is
 * aligned onto the finished picture in the browser (src/lib/process, as on /lab/process), and only the aligned frames
 * are uploaded. Each photo is taken to be the whole sheet of paper: the student moves the four corners onto the
 * sheet's corners if "Tự căn khớp" missed, and the sheet fills the frame.
 */

/** Blank paper in every frame is shifted to this colour, as on /lab/process. */
const PAPER: [number, number, number] = [246, 244, 238];
const SCORE_SCALE = 0.25;
const JPEG_QUALITY = 0.88;

/** The finished picture, which the photos are aligned to: a file just picked, or the work's current picture. */
export type ProcessPicture = { file: File } | { url: string };

/** What the form reads when it sends: the aligned frames in order (JPEG data links), or busy while aligning. */
export type ProcessPhotosHandle = { frames: () => string[]; busy: () => boolean };

type Target = { img: HTMLImageElement; width: number; height: number };
type Step = { id: number; photo: HTMLImageElement; quad: Quad; frame: string | null; score: number | null };

/** The photo's sheet of paper, guessed before aligning: a little inside its edges. */
function startQuad(photo: HTMLImageElement): Quad {
  const { naturalWidth: w, naturalHeight: h } = photo;
  return rectQuad(w * 0.04, h * 0.04, w * 0.92, h * 0.92);
}

/** Warps a photo onto the picture's frame and scores how well it lines up. */
function render(target: Target, photo: HTMLImageElement, quad: Quad): { frame: string; score: number } {
  const dst = rectQuad(0, 0, target.width, target.height);
  const raw = warp(imagePixels(photo), target.width, target.height, homography(dst, quad), PAPER);
  const frame = imageDataToUrl(matchColors(raw, imagePixels(target.img), dst, PAPER, PAPER), JPEG_QUALITY);
  const score = matchScore(imageGray(photo, SCORE_SCALE), imageGray(target.img, SCORE_SCALE), quad, dst, SCORE_SCALE);
  return { frame, score };
}

/** Moves the corners to where the photo best matches the picture, from `quad`. */
function align(target: Target, photo: HTMLImageElement, quad: Quad): Quad {
  const dst = rectQuad(0, 0, target.width, target.height);
  const levels = [
    { scale: 0.25, steps: [16, 8, 4, 2], stride: 1 },
    { scale: 0.5, steps: [1, 0.5], stride: 2 },
  ].map((l) => ({ ...l, src: imageGray(photo, l.scale), target: imageGray(target.img, l.scale) }));
  return autoAlign(levels, quad, dst).quad;
}

/** Lets the page paint (and say "Đang căn…") before a long computation. */
const breathe = () => new Promise((r) => setTimeout(r, 30));

export function ProcessPhotos({
  picture,
  ref,
}: {
  picture: ProcessPicture | null;
  ref: Ref<ProcessPhotosHandle>;
}) {
  const [target, setTarget] = useState<Target | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(1);
  // For the effects below, which must not re-run each time a step changes.
  const latestSteps = useRef(steps);
  useEffect(() => {
    latestSteps.current = steps;
  }, [steps]);

  useImperativeHandle(
    ref,
    () => ({
      frames: () => (steps.every((s) => s.frame) ? steps.map((s) => s.frame as string) : []),
      busy: () => busy !== null || steps.some((s) => !s.frame),
    }),
    [steps, busy],
  );

  // The picture to align to, at the frames' size. A new picture re-aligns every photo already added.
  useEffect(() => {
    let cancelled = false;
    let fileUrl: string | null = null;
    async function load() {
      if (!picture) return setTarget(null);
      setBusy("Đang chuẩn bị ảnh tranh…");
      try {
        fileUrl = "file" in picture ? URL.createObjectURL(picture.file) : null;
        const full = await loadImage(fileUrl ?? ("url" in picture ? picture.url : ""), !fileUrl);
        const size = processFrameSize(full.naturalWidth, full.naturalHeight);
        const img = await resizedImage(full, size.width, size.height);
        if (cancelled) return URL.revokeObjectURL(img.src);
        const next = { img, ...size };
        setTarget((old) => {
          if (old) URL.revokeObjectURL(old.img.src);
          return next;
        });
        for (const step of latestSteps.current) {
          await breathe();
          if (cancelled) return;
          const done = render(next, step.photo, step.quad);
          setSteps((all) => all.map((s) => (s.id === step.id ? { ...s, ...done } : s)));
        }
      } catch {
        if (!cancelled) setError("Không đọc được ảnh tranh để căn ảnh quá trình vẽ.");
      } finally {
        if (fileUrl) URL.revokeObjectURL(fileUrl);
        if (!cancelled) setBusy(null);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [picture]);

  // Free the photos' memory when the form goes away.
  useEffect(
    () => () => {
      for (const s of latestSteps.current) URL.revokeObjectURL(s.photo.src);
    },
    [],
  );

  async function add(files: FileList | null) {
    if (!files || !target) return;
    setError(null);
    const room = MAX_PROCESS_PHOTOS - steps.length;
    const picked = [...files].filter((f) => f.type in IMAGE_TYPES);
    if (picked.length < files.length) setError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
    if (picked.length > room) setError(`Tối đa ${MAX_PROCESS_PHOTOS} ảnh quá trình vẽ, em chọn bớt nhé.`);
    for (const [n, file] of picked.slice(0, room).entries()) {
      setBusy(`Đang căn ảnh ${n + 1}/${Math.min(picked.length, room)}…`);
      await breathe();
      const fileUrl = URL.createObjectURL(file);
      try {
        const full = await loadImage(fileUrl);
        const size = processFrameSize(full.naturalWidth, full.naturalHeight);
        const photo = await resizedImage(full, size.width, size.height);
        const quad = align(target, photo, startQuad(photo));
        const step = { id: nextId.current++, photo, quad, ...render(target, photo, quad) };
        setSteps((all) => [...all, step]);
      } catch {
        setError("Có ảnh không đọc được, em chọn ảnh khác nhé.");
      } finally {
        URL.revokeObjectURL(fileUrl);
      }
    }
    setBusy(null);
  }

  function update(id: number, quad: Quad, redo: boolean) {
    setSteps((all) =>
      all.map((s) => {
        if (s.id !== id) return s;
        return redo && target ? { ...s, quad, ...render(target, s.photo, quad) } : { ...s, quad };
      }),
    );
  }

  async function autoAlignStep(step: Step) {
    if (!target) return;
    setBusy("Đang tự căn khớp…");
    await breathe();
    update(step.id, align(target, step.photo, step.quad), true);
    setBusy(null);
  }

  function remove(id: number) {
    const step = steps.find((s) => s.id === id);
    if (step) URL.revokeObjectURL(step.photo.src);
    setSteps((all) => all.filter((s) => s.id !== id));
    if (editing === id) setEditing(null);
  }

  function move(index: number, by: -1 | 1) {
    setSteps((all) => {
      const next = [...all];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  }

  const ready = target && steps.length > 0 && steps.every((s) => s.frame);
  const active = steps.find((s) => s.id === editing) ?? null;

  return (
    <fieldset className="space-y-4">
      <legend className="font-semibold">
        Ảnh quá trình vẽ <span className="font-normal text-ink-soft">(không bắt buộc)</span>
      </legend>
      <p id="process-hint" className="text-sm text-ink-soft">
        Em chụp vài ảnh trong lúc vẽ, từ nét chì tới gần xong (tối đa {MAX_PROCESS_PHOTOS} ảnh). Chụp thẳng từ trên
        xuống, đủ cả tờ giấy, chỗ đủ sáng, không bật đèn flash. Web tự căn từng ảnh cho khớp với tranh và chỉ giữ phần
        tờ giấy, rồi cho tranh hiện dần từng bước.
      </p>

      {!target ? (
        <p className="text-sm text-ink-soft">{busy ?? "Em chọn ảnh bức tranh trước, rồi thêm ảnh quá trình vẽ."}</p>
      ) : (
        <>
          {steps.length > 0 && (
            <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.id} className="rounded-xl border border-ink/10 bg-white/60 p-2 text-sm">
                  <div className="overflow-hidden rounded-lg bg-wall-deep" style={{ aspectRatio: `${target.width} / ${target.height}` }}>
                    {s.frame && (
                      // eslint-disable-next-line @next/next/no-img-element -- made in this browser, not uploaded yet
                      <img src={s.frame} alt={`Bước ${i + 1} đã căn`} className="size-full object-cover" />
                    )}
                  </div>
                  <p className="mt-1.5 flex justify-between gap-2">
                    <span className="font-semibold">Bước {i + 1}</span>
                    <span className="text-xs text-ink-soft tabular-nums">
                      {s.score === null ? "…" : `khớp ${Math.round(Math.max(0, s.score) * 100)}%`}
                    </span>
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(editing === s.id ? null : s.id)}
                      aria-pressed={editing === s.id}
                      className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold hover:bg-white"
                    >
                      <Crop aria-hidden className="size-3.5" /> Căn lại
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      aria-label={`Đưa bước ${i + 1} lên trước`}
                      className="rounded-full border border-ink/15 p-1 hover:bg-white disabled:opacity-40"
                    >
                      <ArrowLeft aria-hidden className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, 1)}
                      disabled={i === steps.length - 1}
                      aria-label={`Đưa bước ${i + 1} ra sau`}
                      className="rounded-full border border-ink/15 p-1 hover:bg-white disabled:opacity-40"
                    >
                      <ArrowRight aria-hidden className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(s.id)}
                      aria-label={`Xoá bước ${i + 1}`}
                      className="rounded-full border border-ink/15 p-1 text-accent hover:bg-white"
                    >
                      <Trash2 aria-hidden className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}

          {active && (
            <div className="space-y-2 rounded-xl border border-ink/10 bg-white/60 p-3">
              <p className="text-sm">
                Kéo 4 góc đỏ vào đúng 4 góc tờ giấy trong ảnh, hoặc bấm “Tự căn khớp”.
              </p>
              <div className="mx-auto max-w-md overflow-hidden rounded-lg bg-ink/5">
                <QuadEditor
                  label="Ảnh chụp"
                  width={active.photo.naturalWidth}
                  height={active.photo.naturalHeight}
                  quad={active.quad}
                  onChange={(q) => update(active.id, q, false)}
                  onCommit={(q) => update(active.id, q, true)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local photo, not uploaded */}
                  <img src={active.photo.src} alt="Ảnh chụp" className="block size-full" draggable={false} />
                </QuadEditor>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => autoAlignStep(active)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-ink/85 disabled:opacity-50"
                >
                  <Wand2 aria-hidden className="size-4" /> Tự căn khớp
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-full border border-ink/15 px-3.5 py-1.5 text-sm font-semibold hover:bg-white"
                >
                  Xong
                </button>
              </div>
            </div>
          )}

          {steps.length < MAX_PROCESS_PHOTOS && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-ink/20 bg-white/70 px-4 py-2 text-sm font-semibold hover:bg-white has-[:disabled]:cursor-default has-[:disabled]:opacity-50">
              {steps.length === 0 ? "Thêm ảnh quá trình vẽ" : "Thêm ảnh"}
              <input
                type="file"
                multiple
                accept={Object.keys(IMAGE_TYPES).join(",")}
                disabled={busy !== null}
                aria-describedby="process-hint"
                onChange={(e) => {
                  void add(e.target.files);
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </label>
          )}

          {ready && (
            <div className="space-y-2">
              <p className="text-sm font-semibold">Xem trước</p>
              <div className="max-w-md">
                <ProcessViewer
                  frames={[...steps.map((s) => s.frame as string), target.img.src]}
                  width={target.width}
                  height={target.height}
                  title="Quá trình vẽ"
                />
              </div>
            </div>
          )}
        </>
      )}

      <p aria-live="polite" className="min-h-5 text-sm font-semibold text-accent">
        {busy ?? error}
      </p>
    </fieldset>
  );
}

/**
 * Uploads the aligned frames to the links the server gave, in order. False if any upload failed: the server then
 * finds a frame missing and says so.
 */
export async function uploadFrames(
  storage: Pick<ReturnType<NonNullable<ReturnType<typeof browserSupabase>>["storage"]["from"]>, "uploadToSignedUrl">,
  links: { path: string; token: string }[],
  frames: string[],
): Promise<boolean> {
  for (const [i, link] of links.entries()) {
    const blob = await (await fetch(frames[i])).blob();
    const { error } = await storage.uploadToSignedUrl(link.path, link.token, blob, { contentType: PROCESS_TYPE });
    if (error) return false;
  }
  return true;
}

"use client";

import imageCompression from "browser-image-compression";
import { Crop } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { T } from "@/components/i18n/t";
import type { Medium } from "@/lib/artworks/mediums";
import type { Section } from "@/lib/artworks/sections";
import { DESCRIPTION_MAX, FANDOM_MAX, IMAGE_TYPES, MAX_IMAGE_SIDE, TITLE_MAX } from "@/lib/artworks/submission";
import { DescriptionHelpBox, PictureSuggestionBox, usePictureSuggestion } from "./ai-help";
import { Straightener } from "./straighten";

/** The fields a student fills in about a drawing, shared by posting (P2.4) and editing (P2.6). */

export type ArtworkDefaults = {
  title: string;
  theme: string;
  medium: string;
  fandom: string;
  description: string;
};

const EMPTY: ArtworkDefaults = { title: "", theme: "", medium: "", fandom: "", description: "" };

/** The text fields' names, to read them from the form. */
export const DETAIL_FIELDS = ["title", "theme", "medium", "fandom", "description"] as const;

/** Shrinks the picked picture to MAX_IMAGE_SIDE before upload. */
export function shrinkImage(file: File): Promise<File> {
  // On the main thread: the web worker would load the library from a CDN. A few seconds on a phone at most.
  return imageCompression(file, { maxWidthOrHeight: MAX_IMAGE_SIDE, maxSizeMB: 5, useWebWorker: false });
}

export function isAcceptedImage(file: File): boolean {
  return file.type in IMAGE_TYPES;
}

export function ArtworkFields({
  sections,
  mediums,
  fandoms,
  defaults = EMPTY,
  currentImage,
  aiOn = false,
  onPicture,
}: {
  /** The sections the student may pick: open ones, and the work's own when editing (DB.11). */
  sections: Section[];
  /** The mediums the student may pick: open ones, and the work's own when editing (P3.14). */
  mediums: Medium[];
  fandoms: string[];
  defaults?: ArtworkDefaults;
  /** When editing: the small picture of the current one. The picture field is then optional. */
  currentImage?: { url: string | null };
  /** The server has an AI key: suggest from the picked picture (P4.2) and help with the introduction (P4.5). */
  aiOn?: boolean;
  /** Told the picture the form will send each time it changes (picked, straightened), for the process photos (QV.3). */
  onPicture?: (file: File | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState(defaults.description);
  const suggestion = usePictureSuggestion();
  const editing = currentImage !== undefined;
  const input = useRef<HTMLInputElement>(null);
  /** The file the student picked, before any straightening; the straightened copy, once made. */
  const [original, setOriginal] = useState<File | null>(null);
  const [straightened, setStraightened] = useState(false);
  const [straightening, setStraightening] = useState(false);

  // Free the preview's memory when it changes or the form goes away.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function show(file: File | undefined) {
    setPreview(file ? URL.createObjectURL(file) : null);
    onPicture?.(file ?? null);
    if (aiOn) suggestion.pick(file);
  }

  function pick(file: File | undefined) {
    const accepted = file && isAcceptedImage(file) ? file : undefined;
    setOriginal(accepted ?? null);
    setStraightened(false);
    setStraightening(false);
    show(accepted);
  }

  /** Puts `file` in the picture field in place of the picked one, so the form sends it. */
  function use(file: File, isStraightened: boolean) {
    const field = input.current;
    if (!field) return;
    try {
      const list = new DataTransfer();
      list.items.add(file);
      field.files = list.files;
    } catch {
      // Old browsers cannot swap the file: the picked one is sent as it is.
      setStraightening(false);
      return;
    }
    setStraightened(isStraightened);
    setStraightening(false);
    show(file);
  }

  return (
    <>
      <div>
        <label htmlFor="image" className="block font-semibold">
          {editing ? (
            <>
              Ảnh mới <span className="font-normal text-ink-soft">(bỏ trống để giữ ảnh cũ)</span>
            </>
          ) : (
            "Ảnh bức tranh"
          )}
        </label>
        <p id="image-hint" className="mt-1 text-sm text-ink-soft">
          Chụp hoặc scan cả bức tranh, thẳng và đủ sáng. Ảnh JPG, PNG hoặc WebP. Đừng để lộ tên, lớp, trường hay mặt
          người thật trong ảnh.
        </p>
        {editing && !preview && (
          <div className="mt-3 size-32 overflow-hidden rounded-lg border border-ink/10 bg-wall-deep">
            {currentImage.url ? (
              // eslint-disable-next-line @next/next/no-img-element -- private signed link, valid an hour
              <img src={currentImage.url} alt="Ảnh hiện tại" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center p-2 text-center text-xs text-ink-soft">
                Chưa có ảnh xem trước
              </span>
            )}
          </div>
        )}
        <input
          ref={input}
          id="image"
          name="image"
          type="file"
          required={!editing}
          accept={Object.keys(IMAGE_TYPES).join(",")}
          onChange={(e) => pick(e.target.files?.[0])}
          aria-describedby="image-hint"
          className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-wall-deep file:px-4 file:py-2 file:font-semibold"
        />
        {preview && !straightening && (
          // eslint-disable-next-line @next/next/no-img-element -- a local file the student just picked, not yet uploaded
          <img src={preview} alt="Ảnh em vừa chọn" className="mt-3 max-h-72 rounded-lg border border-ink/10" />
        )}
        {original && !straightening && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            {straightened && (
              <span className="text-ink-soft">
                <T vi="Ảnh đã được căn." en="The photo is straightened." />
              </span>
            )}
            <button
              type="button"
              onClick={() => setStraightening(true)}
              className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-3 py-1 font-semibold transition hover:bg-wall-deep"
            >
              <Crop aria-hidden className="size-4" />
              {straightened ? <T vi="Căn lại" en="Straighten again" /> : <T vi="Căn ảnh" en="Straighten" />}
            </button>
            {straightened && (
              <button
                type="button"
                onClick={() => use(original, false)}
                className="rounded-full border border-ink/15 px-3 py-1 font-semibold transition hover:bg-wall-deep"
              >
                <T vi="Dùng ảnh gốc" en="Use the original" />
              </button>
            )}
            {!straightened && (
              <span className="text-ink-soft">
                <T vi="Ảnh nghiêng, lệch hay thừa mép bàn? Căn lại cho thẳng." en="Tilted or showing the desk? Straighten it." />
              </span>
            )}
          </div>
        )}
        {original && straightening && (
          <Straightener file={original} onDone={(f) => use(f, true)} onCancel={() => setStraightening(false)} />
        )}
        {aiOn && (
          <PictureSuggestionBox state={suggestion.state} look={suggestion.look} sections={sections} mediums={mediums} />
        )}
      </div>

      <div>
        <label htmlFor="title" className="block font-semibold">
          Tên tranh
        </label>
        <input
          id="title"
          name="title"
          required
          maxLength={TITLE_MAX}
          autoComplete="off"
          defaultValue={defaults.title}
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
      </div>

      <fieldset>
        <legend className="font-semibold">Khu trưng bày</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {sections.map((t) => (
            <label key={t.id} className="cursor-pointer">
              <input
                type="radio"
                name="theme"
                value={t.id}
                required
                defaultChecked={defaults.theme === t.id}
                className="peer sr-only"
              />
              <span className="block rounded-full border-2 border-ink/10 px-4 py-2 text-sm peer-checked:border-accent peer-checked:font-semibold peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                {t.label}
              </span>
            </label>
          ))}
        </div>
        {sections.some((t) => t.description) && (
          <details className="mt-2 text-sm text-ink-soft">
            <summary className="cursor-pointer">Khu nào hợp với tranh của em?</summary>
            <ul className="mt-1.5 space-y-1">
              {sections
                .filter((t) => t.description)
                .map((t) => (
                  <li key={t.id}>
                    <span className="font-semibold text-ink">{t.label}:</span> {t.description}
                  </li>
                ))}
            </ul>
          </details>
        )}
      </fieldset>

      <div>
        <label htmlFor="medium" className="block font-semibold">
          Vẽ bằng <span className="font-normal text-ink-soft">(không bắt buộc)</span>
        </label>
        <select
          id="medium"
          name="medium"
          defaultValue={defaults.medium}
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        >
          <option value="">Không chọn</option>
          {mediums.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="fandom" className="block font-semibold">
          Nhân vật từ <span className="font-normal text-ink-soft">(không bắt buộc)</span>
        </label>
        <p id="fandom-hint" className="mt-1 text-sm text-ink-soft">
          Tên game, anime hay truyện có nhân vật em vẽ. Chọn tên có sẵn nếu đúng, để tranh vào chung bộ sưu tập.
        </p>
        <input
          id="fandom"
          name="fandom"
          list="fandom-list"
          maxLength={FANDOM_MAX}
          autoComplete="off"
          defaultValue={defaults.fandom}
          aria-describedby="fandom-hint"
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
        <datalist id="fandom-list">
          {fandoms.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
      </div>

      <div>
        <label htmlFor="description" className="block font-semibold">
          Giới thiệu bức tranh <span className="font-normal text-ink-soft">(không bắt buộc)</span>
        </label>
        <p id="description-hint" className="mt-1 text-sm text-ink-soft">
          Em vẽ gì, vẽ trong bao lâu, thích nhất chỗ nào. Không ghi email, số điện thoại hay đường link.
        </p>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={DESCRIPTION_MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-describedby="description-hint description-count"
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
        <p id="description-count" className="mt-1 text-right text-xs text-ink-soft">
          {description.length}/{DESCRIPTION_MAX}
        </p>
        {aiOn && <DescriptionHelpBox description={description} setDescription={setDescription} />}
      </div>
    </>
  );
}

"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ImageOff, Upload } from "lucide-react";
import { paletteColours, type Palette } from "@/lib/artworks/palettes";
import { SECTION_BUCKET } from "@/lib/artworks/buckets";
import {
  saveSectionAction,
  startSectionPictureUploadAction,
  type SectionsState,
} from "@/lib/admin/themes/actions";
import { SECTION_LIMITS, SECTION_WORKS_LIMIT, type SectionRow } from "@/lib/admin/themes/form";
import type { SectionCounts, SectionExtra, SectionWork } from "@/lib/admin/themes/read";
import { browserSupabase } from "@/lib/supabase/browser";
import { BADGE, FIELD, Message, PRIMARY, RoomPreview, SMALL, Swatch } from "../parts";
import { sectionPicture } from "../picture";
import { WorksPanel } from "./works-panel";

const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
const SWATCH =
  "flex cursor-pointer items-center gap-2 rounded-lg border border-ink/15 px-2.5 py-1.5 has-checked:border-ink " +
  "has-checked:bg-wall-deep has-focus-visible:outline-2";
const OFFLINE = "Mất kết nối với máy chủ, thử lại sau.";

type Section = SectionRow & SectionExtra;

/**
 * The section's picture as the form holds it: none (pages take its first work), one of its works on show, the
 * picture uploaded before, or one picked here and not uploaded yet (already a WebP of at most 2 MB).
 */
type Cover =
  | { kind: "none" }
  | { kind: "work"; code: string }
  | { kind: "saved"; path: string; url: string }
  | { kind: "new"; blob: Blob; url: string };

/**
 * One section's page (DB.12). Keeps the last save's message while the fields start over from what the server now
 * has: after a save the page reads the section again, and its `updatedAt` changes with it.
 */
export function SectionEditor(props: {
  section: Section;
  sections: SectionRow[];
  counts: Record<string, SectionCounts>;
  palettes: Palette[];
  /** Null when they could not be read. */
  works: SectionWork[] | null;
  /** The uploaded picture's link, when it has one. */
  pictureUrl: string | null;
}) {
  const [message, setMessage] = useState<SectionsState>({});
  return <Fields key={props.section.updatedAt} {...props} message={message} onMessage={setMessage} />;
}

function savedCover(section: Section, pictureUrl: string | null): Cover {
  if (section.coverCode) return { kind: "work", code: section.coverCode };
  if (section.coverPath && pictureUrl) return { kind: "saved", path: section.coverPath, url: pictureUrl };
  return { kind: "none" };
}
const coverKey = (c: Cover) => (c.kind === "work" ? `w:${c.code}` : c.kind === "saved" ? `p:${c.path}` : c.kind);

function Fields({
  section,
  sections,
  counts,
  palettes,
  works,
  pictureUrl,
  message,
  onMessage,
}: {
  section: Section;
  sections: SectionRow[];
  counts: Record<string, SectionCounts>;
  palettes: Palette[];
  works: SectionWork[] | null;
  pictureUrl: string | null;
  message: SectionsState;
  onMessage: (m: SectionsState) => void;
}) {
  const [label, setLabel] = useState(section.label);
  const [en, setEn] = useState(section.en);
  const [description, setDescription] = useState(section.description);
  const [intro, setIntro] = useState(section.intro);
  const [introEn, setIntroEn] = useState(section.introEn);
  const [letter, setLetter] = useState(section.letter);
  const [palette, setPalette] = useState(section.palette);
  const [accepting, setAccepting] = useState(section.accepting);
  const [cover, setCover] = useState<Cover>(() => savedCover(section, pictureUrl));
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const pictureRef = useRef<HTMLFieldSetElement>(null);

  const onShow = (works ?? []).filter((w) => w.status === "approved" && !w.draft);
  const others = sections.filter((s) => s.id !== section.id);
  const takenBy = new Map(others.map((o) => [o.letter, o.label]));
  const onlyOpen = section.accepting && !others.some((o) => o.accepting);
  const colours = paletteColours(palettes, palette);

  const t = (s: string) => s.trim();
  const dirty =
    t(label) !== t(section.label) ||
    t(en) !== t(section.en) ||
    t(description) !== t(section.description) ||
    t(intro) !== t(section.intro) ||
    t(introEn) !== t(section.introEn) ||
    letter !== section.letter ||
    palette !== section.palette ||
    accepting !== section.accepting ||
    coverKey(cover) !== coverKey(savedCover(section, pictureUrl));

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // A picked picture shows from memory until it is saved; free that copy when another replaces it or the page closes.
  useEffect(() => {
    if (cover.kind !== "new") return;
    return () => URL.revokeObjectURL(cover.url);
  }, [cover]);

  const pick = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    setPreparing(true);
    setPictureProblem(null);
    const made = await sectionPicture(file);
    setPreparing(false);
    if ("error" in made) return setPictureProblem(made.error);
    setCover({ kind: "new", blob: made.blob, url: URL.createObjectURL(made.blob) });
  };

  const pickWork = (code: string) => {
    setCover({ kind: "work", code });
    pictureRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const save = () =>
    startTransition(async () => {
      onMessage({});
      let coverPath = cover.kind === "saved" ? cover.path : "";
      if (cover.kind === "new") {
        const uploaded = await upload(section.id, cover.blob);
        if ("error" in uploaded) return onMessage({ error: uploaded.error });
        coverPath = uploaded.path;
      }
      const form = new FormData();
      form.set("id", section.id);
      form.set("label", label);
      form.set("en", en);
      form.set("description", description);
      form.set("intro", intro);
      form.set("introEn", introEn);
      form.set("letter", letter);
      form.set("palette", palette);
      form.set("accepting", accepting ? "1" : "");
      form.set("coverCode", cover.kind === "work" && !coverGone ? cover.code : "");
      form.set("coverPath", coverPath);
      form.set("base", section.updatedAt);
      onMessage(await saveSectionAction(form).catch(() => ({ error: OFFLINE })));
    });

  const coverWork = cover.kind === "work" ? onShow.find((w) => w.code === cover.code) : undefined;
  // The section's picture was hidden, removed or moved since: saving lets it go. Not told from a list that was cut.
  const coverGone =
    cover.kind === "work" && !coverWork && works !== null && works.length < SECTION_WORKS_LIMIT;
  const coverUrl = cover.kind === "saved" || cover.kind === "new" ? cover.url : (coverWork?.thumbUrl ?? null);

  return (
    <>
      <form
        className="mt-6 space-y-8"
        aria-label="Thông tin khu"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <p className="text-sm text-ink-soft">
          Mã khu <code>{section.id}</code> (không đổi). {countsLine(counts[section.id])}
        </p>

        <section aria-labelledby="section-names" className="space-y-3">
          <h2 id="section-names" className="font-display text-xl font-semibold">
            Tên và lời giới thiệu
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              Tên khu
              <input
                required
                maxLength={SECTION_LIMITS.name}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className={FIELD}
              />
            </label>
            <label className="block text-sm">
              Tên tiếng Anh
              <input
                required
                maxLength={SECTION_LIMITS.name}
                value={en}
                onChange={(e) => setEn(e.target.value)}
                className={FIELD}
              />
            </label>
          </div>
          <label className="block text-sm">
            Mô tả <span className="text-ink-soft">(tranh nào thuộc khu này: hiện cho học sinh khi đăng tranh, và giúp
            AI gợi ý khu)</span>
            <textarea
              rows={2}
              maxLength={SECTION_LIMITS.description}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={FIELD}
            />
          </label>
          <label className="block text-sm">
            Lời giới thiệu
            <textarea
              rows={4}
              aria-describedby="intro-hint"
              maxLength={SECTION_LIMITS.intro}
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
              className={FIELD}
            />
          </label>
          <p id="intro-hint" className="-mt-2 text-xs text-ink-soft">
            Người xem đọc ở trang của khu và trong phòng 3D. Để trống thì không hiện.
          </p>
          <label className="block text-sm">
            Lời giới thiệu tiếng Anh
            <textarea
              rows={3}
              aria-describedby="intro-en-hint"
              maxLength={SECTION_LIMITS.intro}
              value={introEn}
              onChange={(e) => setIntroEn(e.target.value)}
              className={FIELD}
            />
          </label>
          <p id="intro-en-hint" className="-mt-2 text-xs text-ink-soft">
            Khi người xem chọn EN; để trống thì dùng lời tiếng Việt.
          </p>
        </section>

        <section aria-labelledby="section-room" className="space-y-3">
          <h2 id="section-room" className="font-display text-xl font-semibold">
            Phòng 3D và nhận tranh
          </h2>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <label className="block text-sm">
              Chữ cái
              <select value={letter} onChange={(e) => setLetter(e.target.value)} className={`${FIELD} w-auto`}>
                {LETTERS.map((l) => (
                  <option key={l} value={l} disabled={takenBy.has(l)}>
                    {takenBy.has(l) ? `${l} (khu ${takenBy.get(l)} đang dùng)` : l}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                checked={accepting}
                disabled={onlyOpen}
                onChange={(e) => setAccepting(e.target.checked)}
                className="size-4"
              />
              Nhận tranh mới
            </label>
          </div>
          {onlyOpen && (
            <p className="text-xs text-ink-soft">Đây là khu duy nhất đang nhận tranh mới nên không ngừng nhận được.</p>
          )}
          <p className="text-xs text-ink-soft">
            Chữ cái đứng đầu mã phòng 3D (vd. {letter}.2): đổi thì nhãn đã in có thể cần in lại.
          </p>

          <fieldset className="text-sm">
            <legend>Màu phòng 3D</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {[
                ...palettes,
                ...(palettes.some((p) => p.id === palette)
                  ? []
                  : [{ id: palette, label: `${palette} (không còn, phòng dùng màu mặc định)`, colours }]),
              ].map((p) => (
                <label key={p.id} className={SWATCH}>
                  <input
                    type="radio"
                    name="palette"
                    value={p.id}
                    checked={palette === p.id}
                    onChange={() => setPalette(p.id)}
                    className="sr-only"
                  />
                  <Swatch colours={p.colours} />
                  {p.label}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-ink-soft">
              Muốn màu khác?{" "}
              <Link href="/admin/themes#bo-mau" className="underline underline-offset-2">
                Tạo bộ màu mới
              </Link>{" "}
              (lưu phần đang sửa ở đây trước).
            </p>
          </fieldset>
          <div className="flex items-center gap-3">
            <span aria-hidden className={BADGE} style={{ background: colours.accent, color: colours.bannerText }}>
              {letter}
            </span>
            <div className="max-w-md flex-1">
              <RoomPreview colours={colours} name={label.trim() || "Tên khu"} sub={`${en.trim()} · ${letter}.1`} />
            </div>
          </div>
        </section>

        <fieldset ref={pictureRef} aria-describedby="picture-hint" className="space-y-3">
          <legend className="font-display text-xl font-semibold">Ảnh của khu</legend>
          <p id="picture-hint" className="text-sm text-ink-soft">
            Hiện ở trang chủ và đầu trang của khu. Không chọn thì dùng tranh đầu tiên của khu.
          </p>
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex size-32 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-wall-deep">
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a small admin preview
                <img src={coverUrl} alt="Ảnh khu đang chọn" className="size-full object-cover" />
              ) : (
                <ImageOff aria-hidden className="size-6 text-ink-soft" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="cover"
                  checked={cover.kind === "none"}
                  onChange={() => setCover({ kind: "none" })}
                  className="size-4"
                />
                Tranh đầu tiên của khu (tự động)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="cover"
                  checked={cover.kind === "work"}
                  disabled={onShow.length === 0}
                  onChange={() => setCover({ kind: "work", code: onShow[0].code })}
                  className="size-4"
                />
                Một tranh đang trưng bày của khu
                {onShow.length === 0 && <span className="text-ink-soft">(khu chưa có tranh nào đang trưng bày)</span>}
              </label>
              {cover.kind === "work" && (
                <label className="ml-6 block">
                  Tranh làm ảnh khu
                  <select
                    value={cover.code}
                    onChange={(e) => setCover({ kind: "work", code: e.target.value })}
                    className={FIELD}
                  >
                    {!coverWork && (
                      <option value={cover.code}>Tranh {cover.code} (không còn trưng bày ở khu này, lưu thì bỏ)</option>
                    )}
                    {onShow.map((w) => (
                      <option key={w.code} value={w.code}>
                        {w.title} · {w.artist}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="cover"
                  checked={cover.kind === "saved" || cover.kind === "new"}
                  onChange={() => {
                    const saved = savedCover(section, pictureUrl);
                    if (saved.kind === "saved") setCover(saved);
                    else fileInput.current?.click();
                  }}
                  className="size-4"
                />
                Ảnh tải lên
              </label>
              <div className="ml-6 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={SMALL}
                  onClick={() => fileInput.current?.click()}
                  disabled={preparing || pending}
                >
                  <Upload aria-hidden className="size-3.5" />
                  {preparing
                    ? "Đang thu nhỏ ảnh…"
                    : cover.kind === "new" || cover.kind === "saved"
                      ? "Chọn ảnh khác"
                      : "Chọn ảnh"}
                </button>
                {cover.kind === "new" && (
                  <span className="text-xs text-ink-soft">
                    Ảnh mới ({Math.round(cover.blob.size / 1024)} KB), tải lên khi bấm “Lưu khu”.
                  </span>
                )}
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => pick(e.target.files?.[0])}
              />
              {pictureProblem && (
                <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                  {pictureProblem}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <div className="sticky bottom-0 z-10 -mx-4 border-t border-ink/10 bg-wall/95 px-4 py-3 backdrop-blur">
          <Message state={message} className="mb-2" />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={pending || preparing || !dirty} className={PRIMARY}>
              {pending ? "Đang lưu…" : "Lưu khu"}
            </button>
            <span className="text-sm text-ink-soft" aria-live="polite">
              {dirty ? "Có thay đổi chưa lưu." : "Không có thay đổi chưa lưu."}
            </span>
          </div>
        </div>
      </form>

      <WorksPanel
        section={section}
        sections={sections}
        counts={counts}
        works={works}
        coverCode={cover.kind === "work" ? cover.code : null}
        onUse={pickWork}
      />
    </>
  );
}

function countsLine(c: SectionCounts | undefined): string {
  if (!c || c.works === 0) return "Chưa có tranh.";
  return `${c.works} tranh, ${c.onShow} đang trưng bày${c.edits > 0 ? `, ${c.edits} bản sửa của học sinh` : ""}.`;
}

/** Uploads the picture straight to storage, through a signed link the server makes for one new path. */
async function upload(id: string, blob: Blob): Promise<{ path: string } | { error: string }> {
  const started = await startSectionPictureUploadAction(id, { type: blob.type, size: blob.size }).catch(() => ({
    error: OFFLINE,
  }));
  if ("error" in started) return started;
  const supabase = browserSupabase();
  if (!supabase) return { error: "Chưa tải ảnh lên được, thử lại sau ít phút." };
  const { error } = await supabase.storage
    .from(SECTION_BUCKET)
    .uploadToSignedUrl(started.path, started.token, blob, { contentType: blob.type });
  if (error) return { error: "Chưa tải ảnh lên được (mạng chậm hoặc ảnh lỗi), thử lại." };
  return { path: started.path };
}

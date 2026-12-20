"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ImageOff, Pencil, Plus, X } from "lucide-react";
import { DEFAULT_PALETTE, paletteColours, type Palette } from "@/lib/artworks/palettes";
import { saveSectionsAction, type SectionsState } from "@/lib/admin/themes/actions";
import {
  SECTION_LIMITS,
  SectionsFormSchema,
  freeLetter,
  sectionIdFrom,
  sectionsKey,
  type SectionRow,
} from "@/lib/admin/themes/form";
import type { SectionCounts } from "@/lib/admin/themes/read";
import { SectionWorks } from "./section-works";
import { BADGE, FIELD, PRIMARY, SECONDARY, SMALL, Swatch } from "./parts";

const ADD =
  "mt-4 inline-flex items-center gap-1.5 rounded-full border border-dashed border-ink/30 px-4 py-2 text-sm " +
  "font-semibold transition hover:bg-wall-deep disabled:opacity-40";

/** A row and a key that stays while a new section's id follows its name, so its fields keep focus. */
type Item = SectionRow & { key: string };
const toItems = (rows: SectionRow[]): Item[] => rows.map((r) => ({ ...r, key: r.id }));

/** The first problem with the list, in words for the admin, or null. */
function problemOf(rows: SectionRow[]): string | null {
  const parsed = SectionsFormSchema.safeParse(rows);
  if (parsed.success) return null;
  const issue = parsed.error.issues[0];
  const [index] = issue.path;
  return (typeof index === "number" ? `Khu ${index + 1}: ` : "") + issue.message;
}

function countsText(c: SectionCounts | undefined): string {
  if (!c) return "chưa lưu";
  const works = c.works === 0 ? "chưa có tranh" : `${c.works} tranh, ${c.onShow} đang trưng bày`;
  return c.edits > 0 ? `${works}, ${c.edits} bản sửa của học sinh` : works;
}

/**
 * The sections as a short list (DB.11, DB.12): each with its picture, names, letter, palette, works and whether it
 * takes new ones, and a link to its own page, where it is edited. Here: the order, and new sections (a name in both
 * languages; the rest on their page once saved), saved in one go. Moving every work of a section and deleting an
 * empty one happen at once, below, only with nothing left unsaved.
 */
export function SectionsEditor({
  saved,
  base,
  counts,
  palettes,
  covers,
}: {
  saved: SectionRow[];
  base: string;
  counts: Record<string, SectionCounts>;
  palettes: Palette[];
  /** Each section's picture, by id (sectionCover()). */
  covers: Record<string, string | null>;
}) {
  const [state, action, pending] = useActionState<SectionsState, FormData>(saveSectionsAction, {});
  const [items, setItems] = useState<Item[]>(() => toItems(saved));
  const added = useRef(0);

  // After a save, a move or a delete the page reads the list again: start over from it.
  const savedKey = sectionsKey(saved) + base;
  const [shown, setShown] = useState(savedKey);
  if (shown !== savedKey) {
    setShown(savedKey);
    setItems(toItems(saved));
  }

  const dirty = sectionsKey(items) !== sectionsKey(saved);
  const problem = useMemo(() => problemOf(items), [items]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const others = (list: Item[], i: number) => list.filter((_, j) => j !== i);
  // A new section's id and letter follow its name.
  const rename = (i: number, label: string) =>
    setItems((list) =>
      list.map((r, j) => {
        if (j !== i) return r;
        const rest = others(list, i);
        return {
          ...r,
          label,
          id: sectionIdFrom(label, new Set(rest.map((o) => o.id))),
          letter: freeLetter(label, new Set(rest.map((o) => o.letter))) ?? r.letter,
        };
      }),
    );
  const setEn = (i: number, en: string) => setItems((list) => list.map((r, j) => (j === i ? { ...r, en } : r)));
  const move = (from: number, to: number) =>
    setItems((list) => {
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  const add = () =>
    setItems((list) => [
      ...list,
      {
        key: `new-${++added.current}`,
        id: sectionIdFrom("", new Set(list.map((o) => o.id))),
        label: "",
        en: "",
        description: "",
        letter: freeLetter("", new Set(list.map((o) => o.letter))) ?? "A",
        palette: DEFAULT_PALETTE,
        accepting: true,
        isNew: true,
      },
    ]);
  const remove = (i: number) => setItems((list) => others(list, i));
  const paletteName = (id: string) => palettes.find((p) => p.id === id)?.label ?? id;

  return (
    <div className="mt-6 space-y-8">
      <section aria-labelledby="sections-list">
        <h2 id="sections-list" className="font-display text-xl font-semibold">
          Các khu ({items.length}/{SECTION_LIMITS.sections})
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Thứ tự ở đây là thứ tự khu ở trang triển lãm và trong form đăng tranh. Bấm “Sửa” để đổi tên, mô tả, lời giới
          thiệu, chữ cái, màu phòng, ảnh của khu và chuyển từng tranh.
        </p>
        <ol aria-label="Các khu, theo thứ tự" className="mt-4 space-y-3">
          {items.map((r, i) => {
            const name = r.label || "Khu mới";
            const colours = paletteColours(palettes, r.palette);
            const cover = covers[r.id];
            return (
              <li key={r.key} className="rounded-2xl border border-ink/10 bg-white/70 p-3">
                <div className="flex flex-wrap items-center gap-3">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail
                    <img src={cover} alt="" className="size-14 shrink-0 rounded-lg bg-wall-deep object-cover" />
                  ) : (
                    <span
                      aria-hidden
                      className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-wall-deep"
                    >
                      <ImageOff className="size-5 text-ink-soft" />
                    </span>
                  )}
                  <span
                    aria-hidden
                    className={BADGE}
                    style={{ background: colours.accent, color: colours.bannerText }}
                  >
                    {r.letter}
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="font-semibold">
                      {name}
                      {r.en && <span className="font-normal text-ink-soft"> · {r.en}</span>}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-soft">
                      <span className="inline-flex items-center gap-1">
                        <Swatch colours={colours} /> {paletteName(r.palette)}
                      </span>
                      <span>
                        · {r.isNew ? "khu mới, chưa lưu" : countsText(counts[r.id])}
                        {r.accepting ? " · nhận tranh mới" : " · ngừng nhận tranh"}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => move(i, i - 1)}
                      disabled={i === 0}
                      aria-label={`Đưa khu ${name} lên`}
                      className={SMALL}
                    >
                      <ArrowUp className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, i + 1)}
                      disabled={i === items.length - 1}
                      aria-label={`Đưa khu ${name} xuống`}
                      className={SMALL}
                    >
                      <ArrowDown className="size-3.5" aria-hidden />
                    </button>
                    {r.isNew ? (
                      <button
                        type="button"
                        onClick={() => remove(i)}
                        aria-label={`Bỏ khu mới ${name}`}
                        className={SMALL}
                      >
                        <X className="size-3.5" aria-hidden /> Bỏ
                      </button>
                    ) : (
                      <Link href={`/admin/themes/${r.id}`} aria-label={`Sửa khu ${name}`} className={SMALL}>
                        <Pencil className="size-3.5" aria-hidden /> Sửa
                      </Link>
                    )}
                  </div>
                </div>

                {r.isNew && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm">
                      Tên khu
                      <input
                        required
                        maxLength={SECTION_LIMITS.name}
                        value={r.label}
                        onChange={(e) => rename(i, e.target.value)}
                        className={FIELD}
                      />
                    </label>
                    <label className="block text-sm">
                      Tên tiếng Anh
                      <input
                        required
                        maxLength={SECTION_LIMITS.name}
                        value={r.en}
                        onChange={(e) => setEn(i, e.target.value)}
                        className={FIELD}
                      />
                    </label>
                    <p className="text-xs text-ink-soft sm:col-span-2">
                      Mã <code>{r.id}</code>, chữ cái {r.letter}, màu {paletteName(r.palette)}. Lưu rồi bấm “Sửa” để
                      thêm mô tả, lời giới thiệu, ảnh, đổi chữ cái hay màu.
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          onClick={add}
          disabled={items.length >= SECTION_LIMITS.sections}
          className={ADD}
        >
          <Plus className="size-4" aria-hidden /> Thêm khu
        </button>
      </section>

      <form action={action} className="sticky bottom-0 -mx-4 border-t border-ink/10 bg-wall/95 px-4 py-3 backdrop-blur">
        <input type="hidden" name="sections" value={JSON.stringify(items)} />
        <input type="hidden" name="base" value={base} />
        {state.error && (
          <p role="alert" className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {state.error}
          </p>
        )}
        {dirty && problem && (
          <p role="alert" className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {problem}
          </p>
        )}
        {state.saved && !dirty && (
          <p role="status" className="mb-2 rounded-lg bg-wall-deep px-3 py-2 text-sm">
            {state.saved}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending || !dirty || problem !== null}
            className={PRIMARY}
          >
            {pending ? "Đang lưu…" : "Lưu các khu"}
          </button>
          <button
            type="button"
            onClick={() => setItems(toItems(saved))}
            disabled={pending || !dirty}
            className={SECONDARY}
          >
            Bỏ thay đổi
          </button>
          <span className="text-sm text-ink-soft" aria-live="polite">
            {dirty ? "Có thay đổi chưa lưu (thứ tự, khu mới)." : "Không có thay đổi chưa lưu."}
          </span>
        </div>
      </form>

      <SectionWorks sections={saved} counts={counts} locked={dirty} />
    </div>
  );
}

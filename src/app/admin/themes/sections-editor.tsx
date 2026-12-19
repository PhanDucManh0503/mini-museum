"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { PALETTES, SECTION_PALETTES, DEFAULT_PALETTE, paletteOf } from "@/components/gallery-3d/palettes";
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

const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";
const SMALL =
  "inline-flex items-center gap-1 rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold transition " +
  "hover:bg-wall-deep disabled:opacity-40";
const BADGE = "flex size-10 shrink-0 items-center justify-center rounded-lg font-display text-lg font-bold text-white";
const SWATCH =
  "flex cursor-pointer items-center gap-2 rounded-lg border border-ink/15 px-2.5 py-1.5 has-checked:border-ink " +
  "has-checked:bg-wall-deep has-focus-visible:outline-2";
const ADD =
  "mt-4 inline-flex items-center gap-1.5 rounded-full border border-dashed border-ink/30 px-4 py-2 text-sm " +
  "font-semibold transition hover:bg-wall-deep disabled:opacity-40";
const PRIMARY =
  "rounded-full bg-accent px-5 py-2 font-semibold text-white transition hover:opacity-90 disabled:opacity-50";
const SECONDARY =
  "rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-50";
const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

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
 * Edits the sections (DB.11), then saves the whole list in one go: names in both languages, what belongs there,
 * whether it takes new works, its letter and room colours, and the order. A new section's id comes from its name and
 * is fixed once saved. Moving works and deleting a section happen at once, below, only with nothing left unsaved.
 */
export function SectionsEditor({
  saved,
  base,
  counts,
}: {
  saved: SectionRow[];
  base: string;
  counts: Record<string, SectionCounts>;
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
  const set = (i: number, patch: Partial<SectionRow>) =>
    setItems((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  // A new section's id follows its name, and so does its letter until the admin picks one.
  const rename = (i: number, label: string) =>
    setItems((list) =>
      list.map((r, j) => {
        if (j !== i || !r.isNew) return j === i ? { ...r, label } : r;
        const rest = others(list, i);
        const letters = new Set(rest.map((o) => o.letter));
        const autoLetter = freeLetter(r.label, letters);
        return {
          ...r,
          label,
          id: sectionIdFrom(label, new Set(rest.map((o) => o.id))),
          letter: r.letter === autoLetter ? (freeLetter(label, letters) ?? r.letter) : r.letter,
        };
      }),
    );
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

  return (
    <div className="mt-6 space-y-8">
      <section aria-labelledby="sections-list">
        <h2 id="sections-list" className="font-display text-xl font-semibold">
          Các khu ({items.length}/{SECTION_LIMITS.sections})
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Thứ tự ở đây là thứ tự khu ở trang triển lãm và trong form đăng tranh. Mô tả hiện cho học sinh khi chọn khu,
          và giúp AI gợi ý khu cho tranh.
        </p>
        <ol aria-label="Các khu, theo thứ tự" className="mt-4 space-y-3">
          {items.map((r, i) => {
            const takenBy = new Map(others(items, i).map((o) => [o.letter, o.label || o.id]));
            const name = r.label || "Khu mới";
            return (
              <li key={r.key} className="rounded-2xl border border-ink/10 bg-white/70 p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <span
                    aria-hidden
                    className={BADGE}
                    style={{ background: paletteOf(r.palette).accent }}
                  >
                    {r.letter}
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="font-semibold">{name}</p>
                    <p className="text-xs text-ink-soft">
                      Mã <code>{r.id}</code> · {r.isNew ? "khu mới, chưa lưu" : countsText(counts[r.id])}
                      {!r.accepting && " · ngừng nhận tranh"}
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
                    {r.isNew && (
                      <button
                        type="button"
                        onClick={() => remove(i)}
                        aria-label={`Bỏ khu mới ${name}`}
                        className={SMALL}
                      >
                        <X className="size-3.5" aria-hidden /> Bỏ
                      </button>
                    )}
                  </div>
                </div>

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
                      onChange={(e) => set(i, { en: e.target.value })}
                      className={FIELD}
                    />
                  </label>
                </div>
                <label className="mt-3 block text-sm">
                  Mô tả <span className="text-ink-soft">(tranh nào thuộc khu này)</span>
                  <textarea
                    rows={2}
                    maxLength={SECTION_LIMITS.description}
                    value={r.description}
                    onChange={(e) => set(i, { description: e.target.value })}
                    className={FIELD}
                  />
                </label>

                <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3">
                  <label className="block text-sm">
                    Chữ cái
                    <select
                      value={r.letter}
                      onChange={(e) => set(i, { letter: e.target.value })}
                      className={`${FIELD} w-auto`}
                    >
                      {LETTERS.map((l) => (
                        <option key={l} value={l}>
                          {takenBy.has(l) ? `${l} (khu ${takenBy.get(l)} đang dùng)` : l}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input
                      type="checkbox"
                      checked={r.accepting}
                      onChange={(e) => set(i, { accepting: e.target.checked })}
                      className="size-4"
                    />
                    Nhận tranh mới
                  </label>
                </div>

                <fieldset className="mt-3 text-sm">
                  <legend>Màu phòng 3D</legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {[
                      ...SECTION_PALETTES,
                      ...(Object.hasOwn(PALETTES, r.palette) || r.palette === ""
                        ? []
                        : [{ name: r.palette, label: `${r.palette} (không có, phòng dùng màu cổ điển)` }]),
                    ].map((p) => {
                      const colours = paletteOf(p.name);
                      return (
                        <label
                          key={p.name}
                          className={SWATCH}
                        >
                          <input
                            type="radio"
                            name={`palette-${r.key}`}
                            value={p.name}
                            checked={r.palette === p.name}
                            onChange={() => set(i, { palette: p.name })}
                            className="sr-only"
                          />
                          <span aria-hidden className="flex overflow-hidden rounded border border-ink/15">
                            {[colours.wall, colours.accent, colours.floor].map((c) => (
                              <span key={c} className="size-4" style={{ background: c }} />
                            ))}
                          </span>
                          {p.label}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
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
            {dirty ? "Có thay đổi chưa lưu." : "Không có thay đổi chưa lưu."}
          </span>
        </div>
      </form>

      <SectionWorks sections={saved} counts={counts} locked={dirty} />
    </div>
  );
}

"use client";

import { useActionState, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, X } from "lucide-react";
import { saveTourAction, type TourState } from "@/lib/admin/tour/actions";
import { TOUR_LIMITS, tourKey, type TourForm } from "@/lib/admin/tour/form";
import type { TourWork } from "@/lib/admin/tour/read";
import { normalizeForSearch } from "@/lib/artworks/search";

const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";
const SMALL =
  "inline-flex items-center gap-1 rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold transition " +
  "hover:bg-wall-deep disabled:opacity-40";
/** How many works the search shows at once. */
const PICKS = 8;

type Stop = TourForm["stops"][number];

/** Enter in a one-line field would press "Lưu tour" and publish a tour still being edited: only the button saves. */
function keepUnsaved(e: KeyboardEvent<HTMLFormElement>) {
  if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
}

/**
 * Edits the whole tour, then saves it in one go (P3.6): names and introductions, and the stops in order with what
 * the guide says at each. Order changes by dragging a stop's handle, or with its up and down buttons (phones and
 * keyboards). Nothing is saved until "Lưu tour"; leaving with changes not saved asks first.
 */
export function TourEditor({ saved, base, works }: { saved: TourForm; base: string | null; works: TourWork[] }) {
  const [state, action, pending] = useActionState<TourState, FormData>(saveTourAction, {});
  const [tour, setTour] = useState<TourForm>(saved);
  const [query, setQuery] = useState("");
  // The stop being dragged: in a ref for the drop, which may come before React has re-rendered; in state to dim it.
  const dragFrom = useRef<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);

  const byCode = useMemo(() => new Map(works.map((w) => [w.code, w])), [works]);
  const dirty = tourKey(tour) !== tourKey(saved);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const picks = useMemo(() => {
    const q = normalizeForSearch(query);
    if (!q) return [];
    const inTour = new Set(tour.stops.map((s) => s.code));
    return works
      .filter((w) => !inTour.has(w.code))
      .filter((w) => normalizeForSearch(`${w.title} ${w.code} ${w.artist} ${w.section}`).includes(q))
      .slice(0, PICKS);
  }, [query, works, tour.stops]);

  const set = (patch: Partial<TourForm>) => setTour((t) => ({ ...t, ...patch }));
  const setStop = (i: number, patch: Partial<Stop>) =>
    setTour((t) => ({ ...t, stops: t.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const move = (from: number, to: number) =>
    setTour((t) => {
      if (to < 0 || to >= t.stops.length || from === to) return t;
      const stops = [...t.stops];
      const [stop] = stops.splice(from, 1);
      stops.splice(to, 0, stop);
      return { ...t, stops };
    });
  const remove = (i: number) => setTour((t) => ({ ...t, stops: t.stops.filter((_, j) => j !== i) }));
  const add = (code: string) => setTour((t) => ({ ...t, stops: [...t.stops, { code, note: "", noteEn: "" }] }));

  return (
    <form action={action} onKeyDown={keepUnsaved} className="mt-6 space-y-8">
      <input type="hidden" name="tour" value={JSON.stringify(tour)} />
      <input type="hidden" name="base" value={base ?? ""} />

      <section aria-labelledby="tour-names">
        <h2 id="tour-names" className="font-display text-xl font-semibold">
          Tên và lời giới thiệu
        </h2>
        <label className="mt-3 block text-sm">
          Tên tour
          <input
            required
            maxLength={TOUR_LIMITS.title}
            value={tour.title}
            onChange={(e) => set({ title: e.target.value })}
            className={FIELD}
          />
        </label>
        <label className="mt-3 block text-sm">
          Lời giới thiệu <span className="text-ink-soft">(hiện ở đầu trang /tour)</span>
          <textarea
            rows={3}
            maxLength={TOUR_LIMITS.intro}
            value={tour.intro}
            onChange={(e) => set({ intro: e.target.value })}
            className={FIELD}
          />
        </label>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold">Tiếng Anh (khi người xem chọn EN)</summary>
          <label className="mt-2 block">
            Tên tour (tiếng Anh)
            <input
              maxLength={TOUR_LIMITS.title}
              value={tour.titleEn}
              onChange={(e) => set({ titleEn: e.target.value })}
              className={FIELD}
            />
          </label>
          <label className="mt-2 block">
            Lời giới thiệu (tiếng Anh)
            <textarea
              rows={3}
              maxLength={TOUR_LIMITS.intro}
              value={tour.introEn}
              onChange={(e) => set({ introEn: e.target.value })}
              className={FIELD}
            />
          </label>
        </details>
      </section>

      <section aria-labelledby="tour-stops">
        <h2 id="tour-stops" className="font-display text-xl font-semibold">
          Điểm dừng ({tour.stops.length}/{TOUR_LIMITS.stops})
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Kéo biểu tượng ⋮⋮ để đổi thứ tự, hoặc dùng nút lên, xuống. Lời dẫn là câu thuyết minh đọc ở điểm dừng đó, để
          trống thì chỉ giới thiệu tên tranh và người vẽ.
        </p>
        <ol aria-label="Các điểm dừng, theo thứ tự" className="mt-4 space-y-3">
          {tour.stops.map((stop, i) => {
            const work = byCode.get(stop.code);
            return (
              <li
                key={stop.code}
                id={`stop-${stop.code}`}
                onDragOver={(e) => dragFrom.current !== null && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom.current !== null) move(dragFrom.current, i);
                  dragFrom.current = null;
                  setDragging(null);
                }}
                className={`rounded-2xl border bg-white/70 p-3 transition ${
                  dragging === i ? "border-ink/40 opacity-50" : "border-ink/10"
                }`}
              >
                <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                  <button
                    type="button"
                    draggable
                    aria-label={`Kéo để đổi chỗ điểm dừng ${i + 1}`}
                    onDragStart={(e) => {
                      dragFrom.current = i;
                      setDragging(i);
                      e.dataTransfer.effectAllowed = "move";
                      const row = e.currentTarget.closest("li");
                      if (row) e.dataTransfer.setDragImage(row, 24, 24);
                    }}
                    onDragEnd={() => {
                      dragFrom.current = null;
                      setDragging(null);
                    }}
                    className="mt-1 cursor-grab rounded p-1 text-ink-soft hover:bg-wall-deep active:cursor-grabbing"
                  >
                    <GripVertical className="size-5" aria-hidden />
                  </button>
                  <span className="mt-1.5 w-6 shrink-0 text-right font-semibold tabular-nums">{i + 1}</span>
                  {work ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail
                    <img
                      src={work.thumbUrl}
                      alt=""
                      className="size-12 shrink-0 rounded-lg border border-ink/10 bg-wall-deep object-contain sm:size-16"
                    />
                  ) : (
                    <span className="size-12 shrink-0 rounded-lg bg-wall-deep sm:size-16" aria-hidden />
                  )}
                  <div className="min-w-0 flex-1 basis-40">
                    {work ? (
                      <>
                        <p className="font-semibold">{work.title}</p>
                        <p className="text-xs text-ink-soft">
                          {work.artist} · {work.section} · <code>{work.code}</code> ·{" "}
                          {work.source === "catalog" ? "tranh nhập từ Drive" : "tranh học sinh đăng"}
                        </p>
                      </>
                    ) : (
                      <p role="note" className="text-sm text-accent">
                        Tranh <code>{stop.code}</code> không còn triển lãm: tour đang bỏ qua điểm dừng này. Bỏ nó khỏi
                        tour, hoặc hiện lại tranh ở trang Tranh.
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 justify-end gap-1 max-sm:w-full">
                    <button
                      type="button"
                      onClick={() => move(i, i - 1)}
                      disabled={i === 0}
                      aria-label={`Đưa điểm dừng ${i + 1} lên`}
                      className={SMALL}
                    >
                      <ArrowUp className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, i + 1)}
                      disabled={i === tour.stops.length - 1}
                      aria-label={`Đưa điểm dừng ${i + 1} xuống`}
                      className={SMALL}
                    >
                      <ArrowDown className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(i)}
                      disabled={tour.stops.length === 1}
                      aria-label={`Bỏ điểm dừng ${i + 1} khỏi tour`}
                      className={SMALL}
                    >
                      <X className="size-3.5" aria-hidden /> Bỏ
                    </button>
                  </div>
                </div>
                <label className="mt-3 block text-sm">
                  Lời dẫn
                  <textarea
                    rows={2}
                    maxLength={TOUR_LIMITS.note}
                    value={stop.note}
                    onChange={(e) => setStop(i, { note: e.target.value })}
                    aria-label={`Lời dẫn, điểm dừng ${i + 1}`}
                    className={FIELD}
                  />
                </label>
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-ink-soft">
                    Lời dẫn tiếng Anh{stop.noteEn ? "" : " (chưa có)"}
                  </summary>
                  <textarea
                    rows={2}
                    maxLength={TOUR_LIMITS.note}
                    value={stop.noteEn}
                    onChange={(e) => setStop(i, { noteEn: e.target.value })}
                    aria-label={`Lời dẫn tiếng Anh, điểm dừng ${i + 1}`}
                    className={FIELD}
                  />
                </details>
              </li>
            );
          })}
        </ol>

        <div className="mt-4 rounded-2xl border border-dashed border-ink/20 p-4">
          <label className="block text-sm font-semibold">
            Thêm điểm dừng
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tên tranh, mã, người vẽ hoặc khu"
              disabled={tour.stops.length >= TOUR_LIMITS.stops}
              className={FIELD}
            />
          </label>
          {query.trim() !== "" && (
            <ul className="mt-3 space-y-2" aria-label="Tranh tìm được">
              {picks.length === 0 && <li className="text-sm text-ink-soft">Không có tranh nào khớp, hoặc đã có trong tour.</li>}
              {picks.map((w) => (
                <li key={w.code} className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail */}
                  <img src={w.thumbUrl} alt="" className="size-10 rounded border border-ink/10 bg-wall-deep object-contain" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{w.title}</span>{" "}
                    <span className="text-xs text-ink-soft">
                      {w.artist} · {w.section} · <code>{w.code}</code>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => add(w.code)}
                    disabled={tour.stops.length >= TOUR_LIMITS.stops}
                    aria-label={`Thêm “${w.title}” vào cuối tour`}
                    className={SMALL}
                  >
                    <Plus className="size-3.5" aria-hidden /> Thêm
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="sticky bottom-0 -mx-4 border-t border-ink/10 bg-wall/95 px-4 py-3 backdrop-blur">
        {state.error && (
          <p role="alert" className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {state.error}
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
            disabled={pending || !dirty}
            className="rounded-full bg-accent px-5 py-2 font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Đang lưu…" : "Lưu tour"}
          </button>
          <button
            type="button"
            onClick={() => setTour(saved)}
            disabled={pending || !dirty}
            className="rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-50"
          >
            Bỏ thay đổi
          </button>
          <span className="text-sm text-ink-soft" aria-live="polite">
            {dirty ? "Có thay đổi chưa lưu." : "Không có thay đổi chưa lưu."}
          </span>
        </div>
      </div>
    </form>
  );
}

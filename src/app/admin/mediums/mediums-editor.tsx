"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCw, Trash2, X } from "lucide-react";
import { deleteMediumAction, saveMediumsAction, type MediumsState } from "@/lib/admin/mediums/actions";
import {
  MEDIUM_LIMITS,
  inUse,
  mediumIdFrom,
  mediumsKey,
  mediumsProblem,
  type MediumRow,
} from "@/lib/admin/mediums/form";
import type { MediumCounts } from "@/lib/admin/mediums/read";
import { FIELD, Message, PRIMARY, SECONDARY, SMALL } from "../themes/parts";

const ADD =
  "mt-4 inline-flex items-center gap-1.5 rounded-full border border-dashed border-ink/30 px-4 py-2 text-sm " +
  "font-semibold transition hover:bg-wall-deep disabled:opacity-40";

/**
 * A row, a key that stays while a new medium's id changes (so its fields keep focus), and whether the admin typed
 * the id themselves (until then it follows the name).
 */
type Item = MediumRow & { key: string; idTyped: boolean };
const toItems = (rows: MediumRow[]): Item[] => rows.map((r) => ({ ...r, key: r.id, idTyped: true }));

function countsText(c: MediumCounts | undefined): string {
  if (!c) return "chưa đếm được số tranh";
  const works = c.works === 0 ? "chưa có tranh nào" : `${c.works} tranh, ${c.onShow} đang trưng bày`;
  return c.edits > 0 ? `${works}, ${c.edits} bản sửa của học sinh` : works;
}

/**
 * The mediums (P3.14) as one list: each with its id, names, the AI's hint, how to look at a work in it, whether it
 * takes new works, and what uses it; the order, new mediums and every change saved in one go. A medium nothing uses
 * is deleted at once, only with nothing left unsaved.
 */
export function MediumsEditor({
  saved,
  base,
  counts,
}: {
  saved: MediumRow[];
  base: string | null;
  counts: Record<string, MediumCounts>;
}) {
  const [state, action, pending] = useActionState<MediumsState, FormData>(saveMediumsAction, {});
  const [deleted, deleteAction, deleting] = useActionState<MediumsState, FormData>(deleteMediumAction, {});
  const [items, setItems] = useState<Item[]>(() => toItems(saved));
  const added = useRef(0);

  // After a save or a delete the page reads the list again: start over from it.
  const savedKey = mediumsKey(saved) + (base ?? "");
  const [shown, setShown] = useState(savedKey);
  if (shown !== savedKey) {
    setShown(savedKey);
    setItems(toItems(saved));
  }

  const dirty = mediumsKey(items) !== mediumsKey(saved);
  const problem = useMemo(() => mediumsProblem(items), [items]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const others = (list: Item[], i: number) => list.filter((_, j) => j !== i);
  const set = (i: number, change: Partial<Item>) =>
    setItems((list) => list.map((r, j) => (j === i ? { ...r, ...change } : r)));
  // A new medium's id follows its name until the admin types one.
  const rename = (i: number, label: string) =>
    setItems((list) =>
      list.map((r, j) => {
        if (j !== i) return r;
        if (!r.isNew || r.idTyped) return { ...r, label };
        return { ...r, label, id: mediumIdFrom(label, new Set(others(list, i).map((o) => o.id))) };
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
        id: mediumIdFrom("", new Set(list.map((o) => o.id))),
        label: "",
        en: "",
        aiHint: "",
        looking: "",
        lookingEn: "",
        accepting: true,
        isNew: true,
        idTyped: false,
      },
    ]);
  const remove = (i: number) => setItems((list) => others(list, i));

  return (
    <div className="mt-6 space-y-6">
      <section aria-labelledby="mediums-list">
        <h2 id="mediums-list" className="font-display text-xl font-semibold">
          Các chất liệu ({items.length}/{MEDIUM_LIMITS.mediums})
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Thứ tự ở đây là thứ tự trong form đăng tranh và bộ lọc của trang triển lãm.
        </p>
        <Message state={deleted} />
        {items.length === 0 && <p className="mt-4 text-sm text-ink-soft">Chưa có chất liệu nào.</p>}
        <ol aria-label="Các chất liệu, theo thứ tự" className="mt-4 space-y-3">
          {items.map((r, i) => {
            const name = r.label.trim() || "Chất liệu mới";
            const used = !r.isNew && inUse(counts[r.id]);
            const field = (key: string) => `medium-${r.key}-${key}`;
            return (
              <li key={r.key} className="rounded-2xl border border-ink/10 bg-white/70 p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-semibold">
                      {name}
                      {r.en.trim() && <span className="font-normal text-ink-soft"> · {r.en.trim()}</span>}
                    </p>
                    <p className="text-xs text-ink-soft">
                      Mã <code>{r.id || "…"}</code> ·{" "}
                      {r.isNew ? "chất liệu mới, chưa lưu" : countsText(counts[r.id])}
                      {r.accepting ? " · nhận tranh mới" : " · ngừng nhận tranh mới"}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => move(i, i - 1)}
                      disabled={i === 0}
                      aria-label={`Đưa chất liệu ${name} lên`}
                      className={SMALL}
                    >
                      <ArrowUp className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, i + 1)}
                      disabled={i === items.length - 1}
                      aria-label={`Đưa chất liệu ${name} xuống`}
                      className={SMALL}
                    >
                      <ArrowDown className="size-3.5" aria-hidden />
                    </button>
                    {r.isNew ? (
                      <button
                        type="button"
                        onClick={() => remove(i)}
                        aria-label={`Bỏ chất liệu mới ${name}`}
                        className={SMALL}
                      >
                        <X className="size-3.5" aria-hidden /> Bỏ
                      </button>
                    ) : (
                      !used && (
                        <form
                          action={deleteAction}
                          onSubmit={(e) => {
                            if (!window.confirm(`Xoá chất liệu ${name}? Không hoàn tác được.`)) e.preventDefault();
                          }}
                        >
                          <input type="hidden" name="id" value={r.id} />
                          <button
                            type="submit"
                            disabled={dirty || deleting || pending}
                            aria-label={`Xoá chất liệu ${name}`}
                            title={dirty ? "Lưu hoặc bỏ thay đổi trước khi xoá" : undefined}
                            className={SMALL}
                          >
                            <Trash2 className="size-3.5" aria-hidden /> Xoá
                          </button>
                        </form>
                      )
                    )}
                  </div>
                </div>
                {used && (
                  <p className="mt-1 text-xs text-ink-soft">
                    Đã có tranh dùng nên không xoá được. Muốn học sinh thôi chọn thì bỏ chọn “Nhận tranh mới”.
                  </p>
                )}

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {r.isNew && (
                    <div className="text-sm sm:col-span-2">
                      <label htmlFor={field("id")}>Mã chất liệu</label>
                      <input
                        id={field("id")}
                        required
                        maxLength={MEDIUM_LIMITS.id}
                        value={r.id}
                        onChange={(e) => set(i, { id: e.target.value.trim().toLowerCase(), idTyped: true })}
                        aria-describedby={field("id-hint")}
                        className={`${FIELD} font-mono`}
                      />
                      <p id={field("id-hint")} className="mt-1 text-xs text-ink-soft">
                        Chữ thường không dấu, số và gạch nối (vd. sap-mau). Tự điền theo tên; không đổi được sau khi
                        lưu.
                      </p>
                    </div>
                  )}
                  <label className="block text-sm">
                    Tên chất liệu
                    <input
                      required
                      maxLength={MEDIUM_LIMITS.name}
                      value={r.label}
                      onChange={(e) => rename(i, e.target.value)}
                      className={FIELD}
                    />
                  </label>
                  <label className="block text-sm">
                    Tên tiếng Anh
                    <input
                      required
                      maxLength={MEDIUM_LIMITS.name}
                      value={r.en}
                      onChange={(e) => set(i, { en: e.target.value })}
                      className={FIELD}
                    />
                  </label>
                  <div className="text-sm sm:col-span-2">
                    <label htmlFor={field("ai")}>Gợi ý cho AI (tiếng Anh)</label>
                    <input
                      id={field("ai")}
                      required
                      maxLength={MEDIUM_LIMITS.aiHint}
                      value={r.aiHint}
                      onChange={(e) => set(i, { aiHint: e.target.value })}
                      aria-describedby={field("ai-hint")}
                      lang="en"
                      className={FIELD}
                    />
                    <p id={field("ai-hint")} className="mt-1 text-xs text-ink-soft">
                      Tranh vẽ bằng chất liệu này trông ra sao, vd. “wax crayons, thick waxy strokes”.
                    </p>
                  </div>
                  <details className="text-sm sm:col-span-2">
                    <summary className="cursor-pointer font-semibold">
                      Cách xem tranh{" "}
                      <span className="font-normal text-ink-soft">
                        ({r.looking.trim() ? "đã có" : "chưa có, không bắt buộc"})
                      </span>
                    </summary>
                    <p className="mt-1 text-xs text-ink-soft">
                      Hiện ở trang của mỗi tranh vẽ bằng chất liệu này: gợi ý người xem nên nhìn gì. Để trống thì không
                      hiện.
                    </p>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        Cách xem tranh (tiếng Việt)
                        <textarea
                          rows={4}
                          maxLength={MEDIUM_LIMITS.looking}
                          value={r.looking}
                          onChange={(e) => set(i, { looking: e.target.value })}
                          className={FIELD}
                        />
                      </label>
                      <label className="block">
                        Cách xem tranh (tiếng Anh)
                        <textarea
                          rows={4}
                          maxLength={MEDIUM_LIMITS.looking}
                          value={r.lookingEn}
                          onChange={(e) => set(i, { lookingEn: e.target.value })}
                          lang="en"
                          className={FIELD}
                        />
                      </label>
                    </div>
                  </details>
                  <label className="inline-flex items-center gap-2 text-sm sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={r.accepting}
                      onChange={(e) => set(i, { accepting: e.target.checked })}
                      className="size-4"
                    />
                    Nhận tranh mới
                  </label>
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" onClick={add} disabled={items.length >= MEDIUM_LIMITS.mediums} className={ADD}>
          <Plus className="size-4" aria-hidden /> Thêm chất liệu
        </button>
      </section>

      <form action={action} className="sticky bottom-0 -mx-4 border-t border-ink/10 bg-wall/95 px-4 py-3 backdrop-blur">
        <input type="hidden" name="mediums" value={JSON.stringify(items)} />
        <input type="hidden" name="base" value={base ?? ""} />
        {state.error && (
          <div role="alert" className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            <p>{state.error}</p>
            {state.stale && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-danger/40 px-3 py-1 text-xs font-semibold"
              >
                <RotateCw className="size-3.5" aria-hidden /> Tải lại trang
              </button>
            )}
          </div>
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
          <button type="submit" disabled={pending || deleting || !dirty || problem !== null} className={PRIMARY}>
            {pending ? "Đang lưu…" : "Lưu các chất liệu"}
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
            {dirty
              ? "Có thay đổi chưa lưu. Lưu hoặc bỏ thay đổi trước khi xoá chất liệu."
              : "Không có thay đổi chưa lưu."}
          </span>
        </div>
      </form>
    </div>
  );
}

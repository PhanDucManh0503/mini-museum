"use client";

import { useActionState, useState } from "react";
import { deleteSectionAction, moveSectionWorksAction, type SectionsState } from "@/lib/admin/themes/actions";
import type { SectionRow } from "@/lib/admin/themes/form";
import type { SectionCounts } from "@/lib/admin/themes/read";

const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";
const BUTTON =
  "rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-50";

const held = (c: SectionCounts | undefined) => (c ? c.works + c.edits : 0);

function Message({ state }: { state: SectionsState }) {
  if (state.error) {
    return (
      <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {state.error}
      </p>
    );
  }
  if (state.saved) {
    return (
      <p role="status" className="mt-2 rounded-lg bg-wall-deep px-3 py-2 text-sm">
        {state.saved}
      </p>
    );
  }
  return null;
}

/**
 * Moving every work of a section to another, and deleting an empty section (DB.11): done at once, after the admin
 * confirms. Locked while the list above has changes not saved, so the page never mixes the two.
 */
export function SectionWorks({
  sections,
  counts,
  locked,
}: {
  sections: SectionRow[];
  counts: Record<string, SectionCounts>;
  locked: boolean;
}) {
  const [moved, moveAction, moving] = useActionState<SectionsState, FormData>(moveSectionWorksAction, {});
  const [deleted, deleteAction, deleting] = useActionState<SectionsState, FormData>(deleteSectionAction, {});
  const withWorks = sections.filter((s) => held(counts[s.id]) > 0);
  const empty = sections.filter((s) => held(counts[s.id]) === 0);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [gone, setGone] = useState("");
  const label = (id: string) => sections.find((s) => s.id === id)?.label ?? id;

  // Done: the section moved from, or deleted, is no longer a choice.
  const [seen, setSeen] = useState({ moved, deleted });
  if (seen.moved !== moved || seen.deleted !== deleted) {
    setSeen({ moved, deleted });
    if (moved.saved) {
      setFrom("");
      setTo("");
    }
    if (deleted.saved) setGone("");
  }

  return (
    <section aria-labelledby="sections-works" className="rounded-2xl border border-ink/10 p-4">
      <h2 id="sections-works" className="font-display text-xl font-semibold">
        Chuyển tranh và xoá khu
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        Chỉ xoá được khu không còn tranh nào (kể cả tranh chờ duyệt, đã ẩn, và bản sửa của học sinh): chuyển tranh sang
        khu khác trước. Muốn giữ tranh mà không nhận thêm thì bấm “Sửa” ở khu đó rồi bỏ chọn “Nhận tranh mới”.
      </p>
      {locked && (
        <p role="note" className="mt-2 text-sm font-semibold">
          Lưu hoặc bỏ thay đổi ở trên trước khi chuyển tranh hay xoá khu.
        </p>
      )}

      <form
        action={moveAction}
        onSubmit={(e) => {
          const c = counts[from];
          const what = `${c?.works ?? 0} tranh${c?.edits ? ` và ${c.edits} bản sửa` : ""}`;
          if (!window.confirm(`Chuyển ${what} từ khu ${label(from)} sang khu ${label(to)}?`)) {
            e.preventDefault();
          }
        }}
        className="mt-4"
      >
        <fieldset disabled={locked || moving} className="flex flex-wrap items-end gap-3">
          <label className="block min-w-40 flex-1 text-sm">
            Chuyển mọi tranh của khu
            <select name="from" required value={from} onChange={(e) => setFrom(e.target.value)} className={FIELD}>
              <option value="">Chọn khu</option>
              {withWorks.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({counts[s.id]?.works ?? 0} tranh)
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-40 flex-1 text-sm">
            sang khu
            <select name="to" required value={to} onChange={(e) => setTo(e.target.value)} className={FIELD}>
              <option value="">Chọn khu</option>
              {sections
                .filter((s) => s.id !== from)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                    {s.accepting ? "" : " (ngừng nhận tranh)"}
                  </option>
                ))}
            </select>
          </label>
          <button type="submit" disabled={!from || !to || from === to} className={BUTTON}>
            {moving ? "Đang chuyển…" : "Chuyển tranh"}
          </button>
        </fieldset>
        <Message state={moved} />
      </form>

      <form
        action={deleteAction}
        onSubmit={(e) => {
          if (!window.confirm(`Xoá khu ${label(gone)}? Không hoàn tác được.`)) e.preventDefault();
        }}
        className="mt-4"
      >
        <fieldset disabled={locked || deleting} className="flex flex-wrap items-end gap-3">
          <label className="block min-w-40 flex-1 text-sm">
            Xoá khu không còn tranh
            <select name="id" required value={gone} onChange={(e) => setGone(e.target.value)} className={FIELD}>
              <option value="">{empty.length ? "Chọn khu" : "Khu nào cũng còn tranh"}</option>
              {empty.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={!gone} className={BUTTON}>
            {deleting ? "Đang xoá…" : "Xoá khu"}
          </button>
        </fieldset>
        <Message state={deleted} />
      </form>
    </section>
  );
}

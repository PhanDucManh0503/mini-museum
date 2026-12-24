"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { ImageOff, Star } from "lucide-react";
import { moveWorksAction, sectionWorksAction, type SectionsState } from "@/lib/admin/themes/actions";
import { MOVE_LIMIT, SECTION_WORKS_LIMIT, type SectionRow } from "@/lib/admin/themes/form";
import type { SectionCounts, SectionWork } from "@/lib/admin/themes/read";
import { FIELD, Message, SECONDARY, SMALL } from "../parts";

/**
 * A section's works on its page (DB.12): pick some and move them to another section, use one on show as the section's
 * picture (in the form above, saved with it), and bring works of other sections here. Moves happen at once, after the
 * admin confirms. No ordering of works here: the gallery orders them itself.
 */
export function WorksPanel({
  section,
  sections,
  counts,
  works,
  coverCode,
  onUse,
}: {
  section: SectionRow;
  sections: SectionRow[];
  counts: Record<string, SectionCounts>;
  works: SectionWork[] | null;
  coverCode: string | null;
  onUse: (code: string) => void;
}) {
  const others = sections.filter((s) => s.id !== section.id);
  return (
    <div className="mt-10 space-y-8">
      <section aria-labelledby="section-works" className="rounded-2xl border border-ink/10 p-4">
        <h2 id="section-works" className="font-display text-xl font-semibold">
          Tranh trong khu {works ? `(${counts[section.id]?.works ?? works.length})` : ""}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Mọi tranh của khu, kể cả chờ duyệt và đã ẩn. Chọn vài tranh để chuyển sang khu khác; chuyển thì mã phòng 3D
          của tranh đổi theo. Tranh đang trưng bày dùng được làm ảnh khu.
        </p>
        {works && <CutNote works={works} />}
        {works ? (
          <MoveForm
            works={works}
            targets={others}
            fixedTarget={null}
            coverCode={coverCode}
            onUse={onUse}
            listLabel={`Tranh của khu ${section.label}`}
            empty="Khu chưa có tranh nào."
          />
        ) : (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            Chưa đọc được tranh của khu. Tải lại trang sau ít phút.
          </p>
        )}
      </section>

      <AddFromOthers section={section} others={others.filter((s) => (counts[s.id]?.works ?? 0) > 0)} />
    </div>
  );
}

/** Works of another section, loaded when the admin picks it, to move here. */
function AddFromOthers({ section, others }: { section: SectionRow; others: SectionRow[] }) {
  const [from, setFrom] = useState("");
  const [loaded, setLoaded] = useState<{ from: string; works: SectionWork[] } | { error: string } | null>(null);
  const [loading, startLoading] = useTransition();

  const load = (id: string) => {
    // The same section again (after a move): keep its list, and the move's message, until the new one comes.
    if (id !== from) setLoaded(null);
    setFrom(id);
    if (!id) return;
    startLoading(async () => {
      const answer = await sectionWorksAction(id).catch(() => ({ error: "Mất kết nối với máy chủ, thử lại sau." }));
      setLoaded("works" in answer ? { from: id, works: answer.works } : answer);
    });
  };

  return (
    <section aria-labelledby="section-add" className="rounded-2xl border border-ink/10 p-4">
      <h2 id="section-add" className="font-display text-xl font-semibold">
        Thêm tranh từ khu khác
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        Chọn một khu, rồi chọn những tranh muốn chuyển về khu {section.label}.
      </p>
      <label className="mt-3 block max-w-sm text-sm">
        Lấy tranh từ khu
        <select value={from} onChange={(e) => load(e.target.value)} className={FIELD}>
          <option value="">{others.length ? "Chọn khu" : "Khu khác chưa có tranh"}</option>
          {others.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      {loading && (
        <p role="status" className="mt-2 text-sm text-ink-soft">
          Đang đọc tranh…
        </p>
      )}
      {loaded && "error" in loaded && (
        <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {loaded.error}
        </p>
      )}
      {loaded && "works" in loaded && loaded.from === from && <CutNote works={loaded.works} />}
      {loaded && "works" in loaded && loaded.from === from && (
        <MoveForm
          key={loaded.from}
          works={loaded.works}
          targets={[]}
          fixedTarget={section}
          coverCode={null}
          onUse={null}
          listLabel={`Tranh của khu ${others.find((s) => s.id === from)?.label ?? from}`}
          empty="Khu này không còn tranh nào."
          onMoved={() => load(from)}
        />
      )}
    </section>
  );
}

/** Said when the list holds as many works as one read gives: the section has more. */
function CutNote({ works }: { works: SectionWork[] }) {
  if (works.length < SECTION_WORKS_LIMIT) return null;
  return (
    <p role="note" className="mt-2 rounded-lg bg-wall-deep px-3 py-2 text-sm">
      Chỉ hiện {SECTION_WORKS_LIMIT} tranh, tranh đang trưng bày trước. Tranh khác tìm ở trang Tranh.
    </p>
  );
}

/** A list of works to pick from, and the move of those picked: to a section chosen, or to `fixedTarget`. */
function MoveForm({
  works,
  targets,
  fixedTarget,
  coverCode,
  onUse,
  listLabel,
  empty,
  onMoved,
}: {
  works: SectionWork[];
  targets: SectionRow[];
  fixedTarget: SectionRow | null;
  coverCode: string | null;
  onUse: ((code: string) => void) | null;
  listLabel: string;
  empty: string;
  onMoved?: () => void;
}) {
  const [state, action, moving] = useActionState<SectionsState, FormData>(moveWorksAction, {});
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [to, setTo] = useState("");

  // Moved: start the choice over (the page reads the section again; the moved works leave the list).
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.saved) setPicked(new Set());
  }
  useEffect(() => {
    if (state.saved) onMoved?.();
    // Once per move: `state` is a new object each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const present = works.filter((w) => picked.has(w.code));
  const target = fixedTarget ?? targets.find((s) => s.id === to);
  const toggle = (code: string, on: boolean) =>
    setPicked((p) => {
      const next = new Set(p);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });

  if (works.length === 0) return <p className="mt-3 text-sm text-ink-soft">{empty}</p>;
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!target || !window.confirm(`Chuyển ${present.length} tranh sang khu ${target.label}?`)) e.preventDefault();
      }}
      className="mt-3"
    >
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={present.length === works.length}
          onChange={(e) => setPicked(new Set(e.target.checked ? works.map((w) => w.code) : []))}
          className="size-4"
        />
        Chọn tất cả ({works.length})
      </label>
      <ul aria-label={listLabel} className="mt-2 divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white/70">
        {works.map((w) => (
          <li key={w.code} className="flex flex-wrap items-center gap-3 p-2">
            <input
              type="checkbox"
              name="codes"
              value={w.code}
              checked={picked.has(w.code)}
              onChange={(e) => toggle(w.code, e.target.checked)}
              aria-label={`Chọn tranh ${w.title}`}
              className="size-4"
            />
            {w.thumbUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail
              <img src={w.thumbUrl} alt="" className="size-12 shrink-0 rounded-lg bg-wall-deep object-cover" />
            ) : (
              <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-wall-deep">
                <ImageOff className="size-4 text-ink-soft" />
              </span>
            )}
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm font-semibold">{w.title}</p>
              <p className="text-xs text-ink-soft">
                {w.artist || "Chưa có tên"} · {w.statusLabel} · mã {w.code}
              </p>
            </div>
            {onUse && coverCode === w.code && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-wall-deep px-2.5 py-1 text-xs font-semibold"
              >
                <Star aria-hidden className="size-3.5" /> Ảnh khu
              </span>
            )}
            {onUse && coverCode !== w.code && w.status === "approved" && !w.draft && (
              <button
                type="button"
                className={SMALL}
                onClick={() => onUse(w.code)}
                aria-label={`Dùng tranh ${w.title} làm ảnh khu`}
              >
                <Star aria-hidden className="size-3.5" /> Dùng làm ảnh khu
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        {fixedTarget ? (
          <input type="hidden" name="to" value={fixedTarget.id} />
        ) : (
          <label className="block min-w-40 flex-1 text-sm">
            Chuyển tranh đã chọn sang khu
            <select name="to" required value={to} onChange={(e) => setTo(e.target.value)} className={FIELD}>
              <option value="">Chọn khu</option>
              {targets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.accepting ? "" : " (ngừng nhận tranh)"}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="submit"
          disabled={moving || present.length === 0 || present.length > MOVE_LIMIT || !target}
          className={SECONDARY}
        >
          {moving
            ? "Đang chuyển…"
            : fixedTarget
              ? `Chuyển ${present.length} tranh về khu này`
              : `Chuyển ${present.length} tranh đã chọn`}
        </button>
      </div>
      {present.length > MOVE_LIMIT && (
        <p className="mt-2 text-sm text-danger">Mỗi lần chuyển tối đa {MOVE_LIMIT} tranh.</p>
      )}
      <Message state={state} />
    </form>
  );
}

"use client";

import { useActionState, type ReactNode } from "react";
import { REVIEW_NOTE_MAX } from "@/lib/admin/review/form";
import { changeWork, type WorkState } from "@/lib/admin/works/actions";
import type { Medium } from "@/lib/artworks/mediums";
import type { Section } from "@/lib/artworks/sections";
import { DESCRIPTION_MAX, FANDOM_MAX, TITLE_MAX } from "@/lib/artworks/submission";
import type { AdminWork } from "@/lib/admin/works/read";
import { useActionNotice } from "../action-notices";

const SECONDARY =
  "rounded-full border border-ink/15 px-4 py-1.5 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-60";
const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";
/** The note a removal asked for by the student starts with; the admin may change it. */
const REMOVED_ON_REQUEST = "Gỡ theo yêu cầu của em.";

/**
 * What an admin can do to one posted work (P3.4). Everything opens first, so a stray click changes nothing; removing
 * also asks to tick a box, because it cannot be undone. A work its student asked to take down (P2.7) has "Gỡ hẳn"
 * already open. A change that takes the work off the list on show takes this card too, so its confirmation also goes to
 * ActionNotices above the list (action-notices.tsx).
 * `sections`, `mediums`: every one, closed ones too: an admin may file a work anywhere (DB.11, P3.14).
 */
export function WorkControls({
  work,
  sections,
  mediums,
}: {
  work: AdminWork;
  sections: Section[];
  mediums: Medium[];
}) {
  const notify = useActionNotice(work.id);
  const [state, action, pending] = useActionState<WorkState, FormData>(async (previous, form) => {
    const next = await changeWork(previous, form);
    if (next.done) notify({ title: work.title, message: next.done.message });
    return next;
  }, {});
  const op = (name: string) => ({ name, action, artworkId: work.id });

  return (
    <div className="mt-3 space-y-2 text-sm">
      {state.done && (
        <p role="status" className="rounded-lg bg-wall-deep px-3 py-2">
          {state.done.message}
        </p>
      )}
      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">
          {state.error}
        </p>
      )}

      {work.status === "hidden" && (
        <Op {...op("show")}>
          <button type="submit" disabled={pending} className={SECONDARY}>
            {pending ? "Đang tạo lại ảnh…" : "Hiện lại"}
          </button>
        </Op>
      )}

      {work.status !== "removed" && (
        <More summary="Sửa thông tin">
          <Op {...op("edit")}>
            <label className="block">
              Tên tranh
              <input name="title" required maxLength={TITLE_MAX} defaultValue={work.title} className={FIELD} />
            </label>
            <label className="mt-2 block">
              Khu
              <select name="theme" defaultValue={work.theme} className={FIELD}>
                {sections.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                    {t.accepting ? "" : " (ngừng nhận tranh)"}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-2 block">
              Chất liệu
              <select name="medium" defaultValue={work.medium ?? ""} className={FIELD}>
                <option value="">Không rõ</option>
                {mediums.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                    {m.accepting ? "" : " (ngừng nhận tranh)"}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-2 block">
              Nhân vật từ
              <input name="fandom" maxLength={FANDOM_MAX} defaultValue={work.fandom ?? ""} className={FIELD} />
            </label>
            <label className="mt-2 block">
              Giới thiệu của học sinh
              <textarea
                name="description"
                rows={3}
                maxLength={DESCRIPTION_MAX}
                defaultValue={work.description ?? ""}
                className={FIELD}
              />
            </label>
            <button type="submit" disabled={pending} className={`${SECONDARY} mt-2`}>
              Lưu
            </button>
          </Op>
        </More>
      )}

      {work.status === "approved" && (
        <More summary="Ẩn khỏi triển lãm">
          <Op {...op("hide")}>
            <p className="text-ink-soft">
              Tranh rời triển lãm, link và mã QR hiện “không còn trưng bày”. Hiện lại được bất cứ lúc nào.
            </p>
            <label className="mt-2 block">
              Lý do <span className="text-ink-soft">(không bắt buộc, học sinh có thể thấy)</span>
              <textarea name="note" rows={2} maxLength={REVIEW_NOTE_MAX} className={FIELD} />
            </label>
            <button type="submit" disabled={pending} className={`${SECONDARY} mt-2`}>
              Ẩn
            </button>
          </Op>
        </More>
      )}

      {(work.status === "approved" || work.status === "hidden") && (
        <More summary="Gỡ hẳn" open={work.removalRequestedAt !== null}>
          <Op {...op("remove")}>
            <p className="text-ink-soft">
              Dùng khi học sinh xin gỡ hoặc tranh vi phạm quy định. Mọi file của tranh bị xoá (ảnh gốc, ảnh quá trình
              vẽ, bản thu âm, thuyết minh) và tranh rời khỏi tour; link và mã QR hiện “đã gỡ”.
            </p>
            <label className="mt-2 block">
              Lý do <span className="text-ink-soft">(không bắt buộc, học sinh có thể thấy)</span>
              <textarea
                name="note"
                rows={2}
                maxLength={REVIEW_NOTE_MAX}
                defaultValue={work.removalRequestedAt ? REMOVED_ON_REQUEST : undefined}
                className={FIELD}
              />
            </label>
            <label className="mt-2 flex items-center gap-2">
              <input type="checkbox" name="sure" required />
              Gỡ rồi thì không hiện lại được, ảnh gốc cũng mất.
            </label>
            <button
              type="submit"
              disabled={pending}
              className="mt-2 rounded-full bg-red-700 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-60"
            >
              Gỡ
            </button>
          </Op>
        </More>
      )}
    </div>
  );
}

function Op({
  name,
  action,
  artworkId,
  children,
}: {
  name: string;
  action: (form: FormData) => void;
  artworkId: string;
  children: ReactNode;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="op" value={name} />
      <input type="hidden" name="artworkId" value={artworkId} />
      {children}
    </form>
  );
}

function More({ summary, open, children }: { summary: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-lg border border-ink/10 bg-white/50 px-3 py-2">
      <summary className="cursor-pointer font-semibold text-ink-soft group-open:text-ink">{summary}</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

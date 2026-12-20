"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { RotateCw } from "lucide-react";
import { saveSettingsAction, type SettingsState } from "@/lib/admin/settings/actions";
import { BUDGET_MAX, PER_DAY, draftKey, fromDraft, toDraft, type SettingsDraft } from "@/lib/admin/settings/form";
import { NOTICE_MAX, type SiteSettings } from "@/lib/settings/site";
import { FIELD, PRIMARY, SECONDARY } from "../themes/parts";

const CARD = "rounded-xl border border-ink/10 bg-white/60 p-4";

/** A notice's field with how many characters are left. */
function NoticeField({
  id,
  name,
  label,
  value,
  onChange,
  lang,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  lang?: string;
}) {
  return (
    <div className="text-sm">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        name={name}
        rows={3}
        maxLength={NOTICE_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={`${id}-count`}
        lang={lang}
        className={FIELD}
      />
      <p id={`${id}-count`} className="mt-1 text-right text-xs text-ink-soft">
        {value.trim().length}/{NOTICE_MAX} ký tự
      </p>
    </div>
  );
}

/**
 * The site's settings (P3.14) as one form: whether students may send works and edits, the notice for them, the daily
 * limit and the monthly AI budget, saved in one go on top of the settings the page was opened with.
 */
export function SettingsEditor({ saved, base }: { saved: SiteSettings; base: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettingsAction, {});
  const [draft, setDraft] = useState<SettingsDraft>(() => toDraft(saved));

  // After a save the page reads the settings again: start over from them.
  const savedKey = draftKey(toDraft(saved)) + base;
  const [shown, setShown] = useState(savedKey);
  if (shown !== savedKey) {
    setShown(savedKey);
    setDraft(toDraft(saved));
  }

  const dirty = draftKey(draft) !== draftKey(toDraft(saved));
  const problem = useMemo(() => {
    const read = fromDraft(draft);
    return "error" in read ? read.error : null;
  }, [draft]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (change: Partial<SettingsDraft>) => setDraft((d) => ({ ...d, ...change }));

  return (
    <form action={action} className="mt-6 space-y-6">
      <input type="hidden" name="base" value={base} />

      <section aria-labelledby="settings-posting" className={CARD}>
        <h2 id="settings-posting" className="font-display text-xl font-semibold">
          Học sinh gửi tranh
        </h2>
        <label className="mt-3 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="accepting"
            checked={draft.accepting}
            onChange={(e) => set({ accepting: e.target.checked })}
            aria-describedby="settings-accepting-hint"
            className="mt-0.5 size-4"
          />
          <span className="font-semibold">Nhận tranh và bản sửa</span>
        </label>
        <p id="settings-accepting-hint" className="mt-1 text-xs text-ink-soft">
          Bỏ chọn thì học sinh không gửi được tranh mới, bản sửa hay nhờ AI gợi ý, và trang đăng tranh chỉ hiện lời báo.
          Tranh đang tải lên vẫn gửi xong; học sinh vẫn huỷ bản sửa, xoá tranh và xin gỡ tranh được.
        </p>
        {!draft.accepting && (
          <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Sau khi lưu, học sinh sẽ không gửi được tranh tới khi chọn lại ô này.
          </p>
        )}

        <h3 className="mt-5 font-semibold">Lời báo cho học sinh</h3>
        <p className="mt-1 text-xs text-ink-soft">
          Hiện ở đầu trang đăng tranh và trang sửa tranh (vd. hạn gửi tranh, lịch nghỉ). Để trống thì không hiện.
        </p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <NoticeField
            id="notice-vi"
            name="notice"
            label="Tiếng Việt"
            value={draft.notice}
            onChange={(notice) => set({ notice })}
          />
          <NoticeField
            id="notice-en"
            name="notice_en"
            label="Tiếng Anh (không bắt buộc)"
            value={draft.noticeEn}
            onChange={(noticeEn) => set({ noticeEn })}
            lang="en"
          />
        </div>

        <label className="mt-4 block text-sm">
          Số tranh mỗi học sinh gửi được trong 24 giờ
          <input
            type="number"
            name="submissions_per_day"
            required
            min={PER_DAY.min}
            max={PER_DAY.max}
            step={1}
            inputMode="numeric"
            value={draft.submissionsPerDay}
            onChange={(e) => set({ submissionsPerDay: e.target.value })}
            className={`${FIELD} max-w-32`}
          />
        </label>
      </section>

      <section aria-labelledby="settings-ai" className={CARD}>
        <h2 id="settings-ai" className="font-display text-xl font-semibold">
          Chi phí AI
        </h2>
        <label className="mt-3 block text-sm">
          Ngân sách mỗi tháng (USD)
          <input
            type="number"
            name="ai_budget_usd"
            required
            min={0}
            max={BUDGET_MAX}
            step={0.01}
            inputMode="decimal"
            value={draft.aiBudgetUsd}
            onChange={(e) => set({ aiBudgetUsd: e.target.value })}
            aria-describedby="settings-budget-hint"
            className={`${FIELD} max-w-32`}
          />
        </label>
        <p id="settings-budget-hint" className="mt-1 text-xs text-ink-soft">
          Trang Tổng quan so chi phí AI tháng này với số này: vàng từ 80%, đỏ khi hết ngân sách. AI không tự dừng khi
          vượt ngân sách.
        </p>
      </section>

      <div className="sticky bottom-0 -mx-4 border-t border-ink/10 bg-wall/95 px-4 py-3 backdrop-blur">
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
          <button type="submit" disabled={pending || !dirty || problem !== null} className={PRIMARY}>
            {pending ? "Đang lưu…" : "Lưu cài đặt"}
          </button>
          <button
            type="button"
            onClick={() => setDraft(toDraft(saved))}
            disabled={pending || !dirty}
            className={SECONDARY}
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

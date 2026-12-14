"use client";

import { useActionState } from "react";
import { completeWelcome, type WelcomeState } from "@/lib/auth/actions";

export function WelcomeForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<WelcomeState, FormData>(completeWelcome, {});

  return (
    <form action={action} className="mt-8 space-y-6">
      <input type="hidden" name="next" value={next} />

      <div>
        <label htmlFor="displayName" className="block font-semibold">
          Tên hiển thị
        </label>
        <p id="displayName-hint" className="mt-1 text-sm text-ink-soft">
          Mọi người sẽ thấy tên này cạnh tranh của em. Dùng biệt danh, đừng ghi họ tên đầy đủ hay lớp.
        </p>
        <input
          id="displayName"
          name="displayName"
          required
          minLength={2}
          maxLength={40}
          autoComplete="off"
          defaultValue={state.displayName}
          aria-describedby="displayName-hint"
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
      </div>

      <label className="flex items-start gap-3">
        <input type="checkbox" name="acceptRules" required className="mt-1 size-5 shrink-0 accent-accent" />
        <span>Em đã đọc và đồng ý với quy định sử dụng của Mini Museum.</span>
      </label>

      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60"
      >
        {pending ? "Đang lưu…" : "Bắt đầu"}
      </button>
    </form>
  );
}

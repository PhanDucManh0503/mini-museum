"use client";

import { useActionState } from "react";
import { T } from "@/components/i18n/t";
import { acceptRules, type AcceptRulesState } from "@/lib/auth/rules-actions";

/** "Em đã đọc và đồng ý" and the button that records it. */
export function AcceptForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<AcceptRulesState, FormData>(acceptRules, {});
  return (
    <form action={action} className="mt-8 space-y-5">
      <input type="hidden" name="next" value={next} />
      <label className="flex items-start gap-3">
        <input type="checkbox" name="accept" required className="mt-1 size-5 shrink-0 accent-accent" />
        <T
          vi="Em đã đọc và đồng ý với quy định mới của Mini Museum."
          en="I have read and accept the new Mini Museum rules."
        />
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
        {pending ? <T vi="Đang lưu…" en="Saving…" /> : <T vi="Đồng ý và tiếp tục" en="Accept and continue" />}
      </button>
    </form>
  );
}

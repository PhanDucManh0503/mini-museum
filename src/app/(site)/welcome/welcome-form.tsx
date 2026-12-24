"use client";

import { useActionState } from "react";
import { T } from "@/components/i18n/t";
import { completeWelcome, type WelcomeState } from "@/lib/auth/actions";

const ROLES = [
  {
    value: "student",
    vi: "Học sinh",
    en: "Student",
    hintVi: "Đăng tranh của em lên triển lãm, sau khi giáo viên xác nhận tài khoản.",
    hintEn: "Post your drawings once a teacher confirms your account.",
  },
  {
    value: "teacher",
    vi: "Giáo viên, cán bộ nhà trường",
    en: "Teacher or school staff",
    hintVi: "Xin quyền quản trị: duyệt tranh, xác nhận tài khoản học sinh. Chờ người quản trị cao nhất cấp quyền.",
    hintEn: "Ask for admin rights to review drawings and confirm students. The head administrator grants them.",
  },
] as const;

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

      <fieldset>
        <legend className="font-semibold">
          <T vi="Bạn là" en="You are" />
        </legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {ROLES.map((role) => (
            <label
              key={role.value}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink/15 bg-white/60 p-4 transition has-[:checked]:border-accent has-[:checked]:bg-accent-soft/40"
            >
              <input
                type="radio"
                name="accountType"
                value={role.value}
                defaultChecked={role.value === (state.accountType ?? "student")}
                className="mt-1 size-4 shrink-0 accent-accent"
              />
              <span>
                <span className="block font-semibold">
                  <T vi={role.vi} en={role.en} />
                </span>
                <span className="mt-1 block text-sm text-ink-soft">
                  <T vi={role.hintVi} en={role.hintEn} />
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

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

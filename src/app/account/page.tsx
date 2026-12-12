import type { Metadata } from "next";
import { signOut } from "@/lib/auth/actions";
import { requireProfile } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Tài khoản", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

const STATUS: Record<string, { label: string; detail: string }> = {
  pending: {
    label: "Chờ giáo viên xác nhận",
    detail: "Tài khoản của em đã được tạo. Khi giáo viên xác nhận, em sẽ đăng được tranh.",
  },
  active: { label: "Đang hoạt động", detail: "Em có thể đăng tranh để giáo viên duyệt." },
  locked: { label: "Đang bị khoá", detail: "Em hãy liên hệ giáo viên để biết thêm." },
};

/** The signed-in person's own page. Profile editing comes with P2.3, posting with P2.4. */
export default async function AccountPage() {
  const profile = await requireProfile("/account");
  const status = STATUS[profile.status];

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">Xin chào, {profile.displayName}</h1>

      <dl className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <dt className="text-sm text-ink-soft">Trạng thái tài khoản</dt>
        <dd className="mt-1 font-semibold">{status.label}</dd>
        <dd className="mt-1 text-sm text-ink-soft">{status.detail}</dd>
      </dl>

      <form action={signOut} className="mt-8">
        <button
          type="submit"
          className="rounded-full border border-ink/15 px-6 py-3 font-semibold transition hover:bg-wall-deep"
        >
          Đăng xuất
        </button>
      </form>
    </div>
  );
}

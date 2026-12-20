import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInWithGoogle } from "@/lib/auth/actions";
import { landingFor } from "@/lib/auth/roles";
import { getCurrentProfile, getCurrentUserId, safeNext } from "@/lib/auth/session";
import { supabaseConfig } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Đăng nhập", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

const ERRORS: Record<string, string> = {
  cancelled: "Em chưa hoàn tất đăng nhập với Google. Em thử lại nhé.",
  callback: "Đăng nhập không thành công, có thể do liên kết đã hết hạn. Em thử lại nhé.",
  start: "Chưa kết nối được với Google. Em thử lại sau ít phút.",
  config: "Trang web chưa được cấu hình đăng nhập.",
  deleted: "Tài khoản này đã bị xoá. Em đăng nhập lại để tạo tài khoản mới nhé.",
  expired:
    "Phiên quản trị đã hết hạn (2 giờ không dùng hoặc quá 8 giờ từ lúc đăng nhập). Đăng nhập lại để tiếp tục.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  // Empty without a page to return to: after signing in, admins then land on /admin and students on /account.
  const next = safeNext(params.next, "");
  if (await getCurrentUserId()) redirect(landingFor(await getCurrentProfile(), next));

  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  const configured = supabaseConfig() !== null;

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16 sm:py-24">
      <h1 className="font-display text-3xl font-bold">Đăng nhập</h1>
      <p className="mt-3 text-ink-soft">
        Đăng nhập để đăng tranh của em lên phòng tranh. Người xem tranh không cần đăng nhập.
      </p>

      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {configured ? (
        <form action={signInWithGoogle} className="mt-8">
          <input type="hidden" name="next" value={next} />
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-3 rounded-full border border-ink/15 bg-white px-6 py-3 font-semibold transition hover:bg-wall-deep"
          >
            <GoogleMark />
            Đăng nhập bằng Google
          </button>
        </form>
      ) : (
        <p className="mt-8 text-sm text-ink-soft">{ERRORS.config}</p>
      )}

      <p className="mt-6 text-sm text-ink-soft">
        Mật khẩu chỉ nhập trên trang của Google; Mini Museum không biết và không lưu mật khẩu của em.
      </p>
      <p className="mt-3 text-sm text-ink-soft">
        Xem{" "}
        <Link href="/rules" className="underline underline-offset-2 hover:text-ink">
          quy định sử dụng
        </Link>{" "}
        để biết Mini Museum lưu và hiển thị những gì.
      </p>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

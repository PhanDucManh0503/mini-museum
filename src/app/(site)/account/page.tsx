import type { Metadata } from "next";
import Link from "next/link";
import { ProfileAvatar } from "@/components/profile-avatar";
import { avatarOf } from "@/lib/profile/fields";
import { signOut } from "@/lib/auth/actions";
import { isAdmin } from "@/lib/auth/roles";
import { requireProfile } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Tài khoản", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

const STATUS: Record<string, { label: string; detail: string }> = {
  pending: {
    label: "Chờ giáo viên xác nhận",
    detail:
      "Tài khoản của em đã được tạo. Giáo viên sẽ xác nhận khi nhà trường đã nhận giấy đồng ý của bố mẹ em; sau đó em đăng được tranh.",
  },
  active: { label: "Đang hoạt động", detail: "Em có thể đăng tranh để giáo viên duyệt." },
  locked: { label: "Đang bị khoá", detail: "Em hãy hỏi giáo viên mỹ thuật để biết thêm." },
};

/**
 * The signed-in person's own page. Profile editing is /account/profile (P2.3), posting /account/artworks/new (P2.4),
 * their works /account/artworks (P2.5), all three in the tabs of layout.tsx. An admin who opens it is pointed to the
 * admin area.
 */
export default async function AccountPage() {
  const profile = await requireProfile("/account");
  const status = STATUS[profile.status];
  const waiting = profile.pendingDisplayName !== null || profile.pendingBio !== null;

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-10">
      <div className="flex items-center gap-4">
        <ProfileAvatar avatar={avatarOf(profile)} size={64} />
        <h1 className="font-display text-3xl font-bold">Xin chào, {profile.displayName}</h1>
      </div>

      {isAdmin(profile) && (
        <p className="mt-6 rounded-xl bg-ink px-5 py-4 text-sm text-white">
          Bạn là quản trị viên. Duyệt tranh, xem thống kê và quản lý triển lãm ở{" "}
          <Link href="/admin" className="font-semibold underline underline-offset-2">
            khu quản trị
          </Link>
          .
        </p>
      )}

      {/* Posting, the works and the profile are the tabs above (account-tabs.tsx). Only confirmed accounts have a
          public page. */}
      {profile.status === "active" && (
        <p className="mt-6 text-sm">
          <Link href={`/artists/${profile.publicCode}`} className="text-ink-soft underline underline-offset-2 hover:text-ink">
            Xem trang công khai của em
          </Link>
        </p>
      )}
      {waiting && <p className="mt-2 text-sm text-ink-soft">Có thay đổi đang chờ giáo viên duyệt.</p>}

      <dl className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <dt className="text-sm text-ink-soft">Trạng thái tài khoản</dt>
        <dd className="mt-1 font-semibold">{status.label}</dd>
        <dd className="mt-1 text-sm text-ink-soft">{status.detail}</dd>
        {profile.status === "locked" && profile.statusNote && (
          <dd className="mt-2 text-sm">
            <span className="text-ink-soft">Lý do: </span>
            {profile.statusNote}
          </dd>
        )}
      </dl>

      <p className="mt-6 text-sm text-ink-soft">
        Muốn xoá tranh hoặc tài khoản?{" "}
        <Link href="/rules#xoa-du-lieu" className="underline underline-offset-2 hover:text-ink">
          Xem cách xin xoá
        </Link>
        .
      </p>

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

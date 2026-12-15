import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { T } from "@/components/i18n/t";
import { ProfileAvatar } from "@/components/profile-avatar";
import { avatarOf } from "@/lib/profile/fields";
import { signOut } from "@/lib/auth/actions";
import { waitsForAdmin } from "@/lib/auth/roles";
import { requireStudentCorner, type Profile } from "@/lib/auth/session";
import { Recheck } from "./recheck";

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
 * their works /account/artworks (P2.5), all three in the tabs of layout.tsx. Admins are sent to their own area, and a
 * teacher still waiting for admin rights sees only where their request stands (P3.12).
 */
export default async function AccountPage() {
  const profile = await requireStudentCorner("/account");
  if (waitsForAdmin(profile)) return <WaitingForAdmin profile={profile} />;
  const status = STATUS[profile.status];
  const waiting = profile.pendingDisplayName !== null || profile.pendingBio !== null;

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-10">
      <div className="flex items-center gap-4">
        <ProfileAvatar avatar={avatarOf(profile)} size={64} />
        <h1 className="font-display text-3xl font-bold">Xin chào, {profile.displayName}</h1>
      </div>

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

      <SignOut />
    </div>
  );
}

function SignOut() {
  return (
    <form action={signOut} className="mt-8">
      <button type="submit" className="rounded-full border border-ink/15 px-6 py-3 font-semibold transition hover:bg-wall-deep">
        <T vi="Đăng xuất" en="Sign out" />
      </button>
    </form>
  );
}

/**
 * A teacher who asked for admin rights at the welcome step (P3.12): no student's corner (they cannot post), just
 * where the request stands. Once the super admin grants it, this page sends them to /admin (requireStudentCorner),
 * by itself: Recheck reloads it every few seconds.
 */
function WaitingForAdmin({ profile }: { profile: Profile }) {
  const steps = [
    { vi: "Đã gửi yêu cầu", en: "Request sent", done: true },
    { vi: "Chờ cấp quyền quản trị", en: "Waiting for admin rights", done: false },
    { vi: "Vào khu quản trị", en: "Open the admin area", done: false },
  ];
  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-10">
      <Recheck />
      <div className="flex items-center gap-4">
        <ProfileAvatar avatar={avatarOf(profile)} size={64} />
        <h1 className="font-display text-3xl font-bold">
          <T vi="Xin chào," en="Hello," /> {profile.displayName}
        </h1>
      </div>

      <section aria-labelledby="request" className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <h2 id="request" className="font-semibold">
          <T vi="Đang chờ cấp quyền quản trị" en="Waiting for admin rights" />
        </h2>
        <T
          as="div"
          className="mt-2 text-sm text-ink-soft"
          vi="Bạn đã đăng ký là giáo viên, cán bộ nhà trường. Người giữ quyền quản trị cao nhất sẽ đối chiếu tên và email Google của bạn rồi cấp quyền. Cứ để trang này mở: được cấp xong, trang tự đưa bạn vào khu quản trị, và từ đó mỗi lần đăng nhập bạn vào thẳng đó."
          en="You signed up as a teacher or school staff member. The head administrator will check your name and Google email, then grant you admin rights. Keep this page open: once they do, it takes you to the admin area by itself, and every later sign-in goes straight there."
        />
        <ol className="mt-5 space-y-3">
          {steps.map((step, i) => (
            <li key={step.vi} className="flex items-center gap-3 text-sm">
              <span
                className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  step.done ? "bg-accent text-white" : i === 1 ? "border-2 border-accent text-accent" : "border border-ink/20 text-ink-soft"
                }`}
              >
                {step.done ? <Check aria-hidden className="size-4" /> : i + 1}
              </span>
              <span className={i === 1 ? "font-semibold" : step.done ? "" : "text-ink-soft"}>
                <T vi={step.vi} en={step.en} />
              </span>
            </li>
          ))}
        </ol>
        <Link
          href="/account"
          prefetch={false}
          className="mt-6 inline-block rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent/90"
        >
          <T vi="Kiểm tra lại" en="Check again" />
        </Link>
      </section>

      <T
        as="div"
        className="mt-6 text-sm text-ink-soft"
        vi={
          <>
            Trong lúc chờ, bạn vẫn{" "}
            <Link href="/gallery" className="underline underline-offset-2 hover:text-ink">
              xem triển lãm
            </Link>{" "}
            như mọi người. Chọn nhầm, bạn là học sinh? Báo giáo viên mỹ thuật: tài khoản sẽ được chuyển thành tài khoản
            học sinh.
          </>
        }
        en={
          <>
            Meanwhile you can still{" "}
            <Link href="/gallery" className="underline underline-offset-2 hover:text-ink">
              visit the exhibition
            </Link>{" "}
            like everyone else. Picked this by mistake and you are a student? Tell your art teacher: the account will be
            turned into a student account.
          </>
        }
      />

      <SignOut />
    </div>
  );
}

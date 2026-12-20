import type { Metadata } from "next";
import Link from "next/link";
import { requireStudentCorner } from "@/lib/auth/session";
import { avatarOf, formatAvatar } from "@/lib/profile/fields";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Sửa hồ sơ", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

/** P2.3: a student edits their avatar, display name and bio. Name and bio changes wait for a teacher. */
export default async function EditProfilePage() {
  const profile = await requireStudentCorner("/account/profile", { changes: true });

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-10">
      <p className="text-sm">
        <Link href="/account" className="text-ink-soft underline underline-offset-2 hover:text-ink">
          ← Tài khoản
        </Link>
      </p>
      <h1 className="mt-3 font-display text-3xl font-bold">Sửa hồ sơ</h1>
      <p className="mt-3 text-ink-soft">
        Hình đại diện đổi ngay. Tên hiển thị và lời giới thiệu mới sẽ hiện cho mọi người sau khi giáo viên duyệt.
      </p>

      {profile.status === "locked" ? (
        <p className="mt-8 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          Tài khoản đang bị khoá nên chưa sửa được hồ sơ.
        </p>
      ) : (
        <ProfileForm
          // Show what is waiting for a teacher, so the student keeps editing from there.
          initial={{
            displayName: profile.pendingDisplayName ?? profile.displayName,
            bio: profile.pendingBio ?? profile.bio ?? "",
            avatar: formatAvatar(avatarOf(profile)),
          }}
          approved={{ displayName: profile.displayName, bio: profile.bio ?? "" }}
          waiting={{ displayName: profile.pendingDisplayName !== null, bio: profile.pendingBio !== null }}
        />
      )}
    </div>
  );
}

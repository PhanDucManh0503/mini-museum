import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import { getCurrentProfile } from "@/lib/auth/session";

/** The signed-in admin at the foot of the side bar: their name, their own account page, and signing out. */
export async function AdminAccount() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2.5">
      <Link href="/account" className="min-w-0 text-sm hover:underline" title="Trang tài khoản của bạn">
        <span className="block truncate font-semibold">{profile.displayName}</span>
        <span className="block text-xs text-white/55">{profile.role === "super_admin" ? "Quản trị chính" : "Quản trị"}</span>
      </Link>
      <form action={signOut}>
        <button
          type="submit"
          className="flex size-8 items-center justify-center rounded-md text-white/70 transition hover:bg-white/10 hover:text-white"
          aria-label="Đăng xuất"
          title="Đăng xuất"
        >
          <LogOut aria-hidden className="size-4" />
        </button>
      </form>
    </div>
  );
}

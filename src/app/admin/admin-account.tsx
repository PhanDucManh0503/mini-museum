import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import { getCurrentProfile } from "@/lib/auth/session";

/** The signed-in admin at the foot of the side bar: their name and role, and signing out. */
export async function AdminAccount() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2.5">
      {/* Not a link: admins have no student's corner, /account sends them back here (P3.12). */}
      <p className="min-w-0 text-sm">
        <span className="block truncate font-semibold">{profile.displayName}</span>
        <span className="block text-xs text-white/55">{profile.role === "super_admin" ? "Quản trị chính" : "Quản trị"}</span>
      </p>
      <AdminSignOut />
    </div>
  );
}

/** Signing out, on its own in the bar of phones and tablets, where the block above has no room. */
export function AdminSignOut() {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className="flex size-9 items-center justify-center rounded-md text-white/70 transition hover:bg-white/10 hover:text-white"
        aria-label="Đăng xuất"
        title="Đăng xuất"
      >
        <LogOut aria-hidden className="size-4" />
      </button>
    </form>
  );
}

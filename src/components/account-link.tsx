import Link from "next/link";
import { CircleUserRound } from "lucide-react";
import { homeFor, isAdmin } from "@/lib/auth/roles";
import { getCurrentProfile, getCurrentUserId } from "@/lib/auth/session";
import { supabaseConfig } from "@/lib/supabase/server";
import { LinkPending } from "./link-pending";

const CLASS =
  "relative flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-1.5 text-sm font-medium text-ink-soft transition hover:bg-wall-deep hover:text-ink sm:px-3";

/**
 * The header's account entry: "Đăng nhập", or the person's display name, leading to their home: the admin area for
 * admins, their own page for students. Reads the session cookie, so the
 * header renders it inside <Suspense> and every page keeps its prerendered shell.
 */
export async function AccountLink() {
  if (!supabaseConfig()) return null;
  const userId = await getCurrentUserId();
  if (!userId) {
    return (
      <Link href="/login" className={CLASS} aria-label="Đăng nhập">
        <CircleUserRound aria-hidden className="size-5" />
        <span className="hidden sm:inline">Đăng nhập</span>
      </Link>
    );
  }
  const profile = await getCurrentProfile();
  const name = profile?.displayName ?? "Tài khoản";
  const admin = isAdmin(profile);
  return (
    <Link
      href={profile ? homeFor(profile) : "/welcome"}
      className={CLASS}
      aria-label={admin ? `Khu quản trị: ${name}` : `Tài khoản: ${name}`}
    >
      <CircleUserRound aria-hidden className="size-5 text-accent" />
      <span className="hidden max-w-32 truncate sm:inline">{name}</span>
      {/* Around the icon on phones, whose header has no room for a spinner of its own. */}
      <LinkPending className="absolute inset-0 m-auto size-7 text-accent sm:static sm:m-0 sm:size-3.5" />
    </Link>
  );
}

/** Same size as the link, so the header does not shift while the session is read. */
export function AccountLinkFallback() {
  return <span aria-hidden className="block h-9 w-8 shrink-0 sm:w-28" />;
}

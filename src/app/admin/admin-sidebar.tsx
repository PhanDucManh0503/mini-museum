"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkPending } from "@/components/link-pending";
import {
  AudioLines,
  Brush,
  ClipboardCheck,
  ExternalLink,
  Flag,
  History,
  Images,
  LayoutGrid,
  Landmark,
  LayoutDashboard,
  QrCode,
  Route,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon };

/** The admin pages, grouped by the job they do. Every admin page is here; a new one gets a line. */
const GROUPS: { title: string | null; items: Item[] }[] = [
  { title: null, items: [{ href: "/admin", label: "Tổng quan", icon: LayoutDashboard }] },
  {
    title: "Duyệt và xử lý",
    items: [
      { href: "/admin/review", label: "Duyệt tranh", icon: ClipboardCheck },
      { href: "/admin/reports", label: "Báo cáo", icon: Flag },
      { href: "/admin/accounts", label: "Tài khoản", icon: Users },
    ],
  },
  {
    title: "Triển lãm",
    items: [
      { href: "/admin/artworks", label: "Tranh", icon: Images },
      { href: "/admin/themes", label: "Khu trưng bày", icon: LayoutGrid },
      { href: "/admin/mediums", label: "Chất liệu", icon: Brush },
      { href: "/admin/tour", label: "Tour", icon: Route },
      { href: "/admin/narration", label: "Thuyết minh", icon: AudioLines },
      { href: "/admin/labels", label: "In nhãn", icon: QrCode },
    ],
  },
  {
    title: "Công cụ",
    items: [
      { href: "/admin/assistant", label: "Trợ lý AI", icon: Sparkles },
      { href: "/admin/history", label: "Lịch sử thao tác", icon: History },
      { href: "/admin/settings", label: "Cài đặt", icon: Settings },
    ],
  },
];

/** /admin is current only on itself; every other page also on the pages under it. */
function isCurrent(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The admin area's own frame: a dark side bar on wide screens, a dark bar with a scrolling menu on phones. It looks
 * nothing like the exhibition on purpose, so an organiser always knows which side of the site they are on. `account`
 * is the signed-in admin's name and sign-out, read on the server, at the foot of the side bar; `signOut` is the button
 * alone, in the phone's bar: admins have no other page to sign out on.
 */
export function AdminSidebar({ account, signOut }: { account: React.ReactNode; signOut: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <aside className="bg-ink text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col print:hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5 lg:py-6">
        <Link href="/admin" className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-white/10">
            <Landmark aria-hidden className="size-5" />
          </span>
          <span className="leading-tight">
            <span className="block font-display text-base font-bold">Mini Museum</span>
            <span className="block text-xs text-white/60">Khu quản trị</span>
          </span>
        </Link>
        <div className="flex items-center gap-1 lg:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-white/70 hover:bg-white/10 hover:text-white"
          >
            Trang triển lãm <ExternalLink aria-hidden className="size-3.5" />
          </Link>
          {signOut}
        </div>
      </div>

      <nav aria-label="Khu quản trị" className="overflow-x-auto px-3 pb-3 lg:flex-1 lg:overflow-y-auto lg:pb-6">
        <ul className="flex gap-1 lg:flex-col lg:gap-0">
          {GROUPS.map((group) => (
            <li key={group.title ?? "home"} className="contents lg:block">
              {group.title && (
                <p className="hidden px-3 pb-1.5 pt-5 text-[11px] font-semibold uppercase tracking-wider text-white/45 lg:block">
                  {group.title}
                </p>
              )}
              <ul className="contents lg:block lg:space-y-0.5">
                {group.items.map(({ href, label, icon: Icon }) => (
                  <li key={href} className="shrink-0">
                    <Link
                      href={href}
                      aria-current={isCurrent(pathname, href) ? "page" : undefined}
                      className="flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white aria-[current=page]:bg-white aria-[current=page]:text-ink"
                    >
                      <Icon aria-hidden className="size-4 shrink-0" />
                      {label}
                      <LinkPending className="ml-auto size-3.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>

      <div className="hidden border-t border-white/10 px-3 py-4 lg:block">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/75 transition hover:bg-white/10 hover:text-white"
        >
          <ExternalLink aria-hidden className="size-4" />
          Xem trang triển lãm
        </Link>
        {account}
      </div>
    </aside>
  );
}

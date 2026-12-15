"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Images, PenLine, UserRound, type LucideIcon } from "lucide-react";
import { T } from "@/components/i18n/t";
import { useT } from "@/components/i18n/use-lang";

type Tab = { href: string; vi: string; en: string; icon: LucideIcon; current: (path: string) => boolean };

const TABS: Tab[] = [
  { href: "/account", vi: "Trang của em", en: "My page", icon: House, current: (p) => p === "/account" },
  {
    href: "/account/artworks",
    vi: "Tác phẩm của em",
    en: "My works",
    icon: Images,
    // A work's edit page belongs to the list of works.
    current: (p) => p.startsWith("/account/artworks") && p !== "/account/artworks/new",
  },
  { href: "/account/artworks/new", vi: "Đăng tranh", en: "Post a work", icon: PenLine, current: (p) => p === "/account/artworks/new" },
  { href: "/account/profile", vi: "Hồ sơ", en: "Profile", icon: UserRound, current: (p) => p === "/account/profile" },
];

/** The student's corner: the same four places on every page of /account, the current one marked. */
export function AccountTabs() {
  const pathname = usePathname();
  const t = useT();
  return (
    <div className="border-b border-ink/10 bg-accent-soft/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 pt-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <p className="pb-1 font-display text-sm font-semibold text-accent sm:pb-3">
          <T vi="Góc của em" en="My corner" />
        </p>
        <nav aria-label={t("Góc của em", "My corner")} className="-mb-px overflow-x-auto">
          <ul className="flex gap-1">
            {TABS.map(({ href, vi, en, icon: Icon, current }) => (
              <li key={href} className="shrink-0">
                <Link
                  href={href}
                  aria-current={current(pathname) ? "page" : undefined}
                  className="flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-3 pb-3 pt-1 text-sm font-medium text-ink-soft transition hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent"
                >
                  <Icon aria-hidden className="size-4" />
                  <T vi={vi} en={en} />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}

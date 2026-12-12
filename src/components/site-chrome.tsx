import { Suspense } from "react";
import Link from "next/link";
import { Landmark } from "lucide-react";
import { AccountLink, AccountLinkFallback } from "@/components/account-link";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";

const NAV = [
  { href: "/gallery", label: "Triển lãm", short: "Triển lãm" },
  { href: "/gallery/3d", label: "Phòng tranh 3D", short: "3D" },
  { href: "/tour", label: "Tham quan theo tour", short: "Tour" },
] as const;

export function SiteHeader() {
  return (
    <header className="border-b border-ink/10 bg-wall/90 backdrop-blur supports-[backdrop-filter]:bg-wall/75 sticky top-0 z-20">
      <div className="mx-auto flex h-[56px] max-w-6xl items-center justify-between gap-x-2 px-4 sm:gap-x-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <Landmark aria-hidden className="size-5 text-accent sm:size-6" />
          <span className="whitespace-nowrap font-display text-base font-bold tracking-tight sm:text-xl">{SITE_NAME}</span>
        </Link>
        <div className="flex items-center gap-0.5 sm:gap-1">
          <nav aria-label="Điều hướng chính" className="flex gap-0.5 text-sm font-medium sm:gap-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap rounded-full px-2 py-2 text-ink-soft transition hover:bg-wall-deep hover:text-ink sm:px-3"
              >
                {/* Short labels on phones keep the header on one line (the 3D page relies on its height). */}
                <span className="sm:hidden">{item.short}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            ))}
          </nav>
          <Suspense fallback={<AccountLinkFallback />}>
            <AccountLink />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-ink/10 bg-wall-deep/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-ink-soft sm:flex-row sm:justify-between sm:px-6">
        <p>
          {SITE_NAME}: {SITE_TAGLINE}. Tác phẩm thuộc quyền của học sinh sáng tác.
        </p>
        <Link href="/rules" className="shrink-0 underline underline-offset-2 hover:text-ink">
          Quy định sử dụng
        </Link>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { Landmark } from "lucide-react";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";

const NAV = [
  { href: "/gallery", label: "Triển lãm" },
  { href: "/tour", label: "Tham quan theo tour" },
] as const;

export function SiteHeader() {
  return (
    <header className="border-b border-ink/10 bg-wall/90 backdrop-blur supports-[backdrop-filter]:bg-wall/75 sticky top-0 z-20">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <Landmark aria-hidden className="size-6 text-accent" />
          <span className="font-display text-xl font-bold tracking-tight">{SITE_NAME}</span>
        </Link>
        <nav aria-label="Điều hướng chính" className="flex gap-1 text-sm font-medium">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full px-3 py-1.5 text-ink-soft transition hover:bg-wall-deep hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-ink/10 bg-wall-deep/60">
      <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-ink-soft sm:px-6">
        <p>
          {SITE_NAME}: {SITE_TAGLINE}. Tác phẩm thuộc quyền của học sinh sáng tác.
        </p>
      </div>
    </footer>
  );
}

import Link from "next/link";

const LINKS = [
  { href: "/admin", label: "Duyệt tranh" },
  { href: "/admin/artworks", label: "Tranh" },
  { href: "/admin/reports", label: "Báo cáo" },
  { href: "/admin/accounts", label: "Tài khoản" },
  { href: "/admin/tour", label: "Tour" },
  { href: "/admin/labels", label: "In nhãn" },
  { href: "/admin/narration", label: "Thuyết minh" },
  { href: "/admin/stats", label: "Thống kê" },
  { href: "/admin/assistant", label: "Trợ lý" },
] as const;

/** Moves between the admin pages. */
export function AdminNav({ current }: { current: (typeof LINKS)[number]["href"] }) {
  return (
    <nav aria-label="Khu quản trị" className="mt-4 flex flex-wrap gap-2 text-sm">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.href === current ? "page" : undefined}
          className="rounded-full border border-ink/15 px-4 py-1.5 font-semibold transition hover:bg-wall-deep aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-white"
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

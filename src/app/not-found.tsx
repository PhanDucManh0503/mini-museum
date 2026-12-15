import Link from "next/link";
import { T } from "@/components/i18n/t";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";

/**
 * Every 404: unknown paths, wrong codes (src/proxy.ts) and pages that call notFound(). It renders outside the site's
 * route group, so it brings the site's header and footer itself; an admin page that is not for this visitor ends here
 * too and looks like any other missing page.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-16 text-center sm:py-24">
          <p className="font-display text-5xl font-bold text-accent sm:text-6xl">404</p>
          <h1 className="mt-3 font-display text-2xl font-bold sm:mt-4 sm:text-3xl">
            <T vi="Không tìm thấy trang này" en="Page not found" />
          </h1>
          <p className="mt-3 text-ink-soft">
            <T
              vi="Đường dẫn hoặc mã QR có thể bị sai. Mời bạn quay lại khu triển lãm để xem các tác phẩm."
              en="The link or QR code may be wrong. Head back to the exhibition to see the works."
            />
          </p>
          <Link
            href="/gallery"
            className="mt-8 rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
          >
            <T vi="Về khu triển lãm" en="Back to the exhibition" />
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

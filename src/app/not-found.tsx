import { PageNotFound } from "@/components/page-not-found";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";

/**
 * Every 404 decided before a page renders: unknown paths and wrong codes (src/proxy.ts). It renders outside the
 * site's route group, so it brings the site's header and footer itself; an admin page that is not for this visitor
 * ends here too and looks like any other missing page.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <PageNotFound />
      </main>
      <SiteFooter />
    </>
  );
}

import { SiteFooter, SiteHeader } from "@/components/site-chrome";

/**
 * The exhibition's frame: header, footer and the room between them, for visitors and students alike. The admin
 * area (src/app/admin) sits outside this group and has its own frame, so the two never look like the same place.
 */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}

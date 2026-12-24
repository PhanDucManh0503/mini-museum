import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminAccount, AdminSignOut } from "./admin-account";
import { AdminSidebar } from "./admin-sidebar";

export const metadata: Metadata = { robots: { index: false } };

/**
 * The admin area's frame, outside the exhibition's (src/app/(site)): no public header or footer, a side bar with
 * every admin page instead. Who may come in is decided before this renders: src/proxy.ts answers a real 404 to
 * anyone who is not an active admin, and every page checks again with requireAdmin (src/lib/admin/access.ts).
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col bg-wall-deep/40 lg:flex-row">
      <AdminSidebar
        account={
          <Suspense fallback={null}>
            <AdminAccount />
          </Suspense>
        }
        signOut={<AdminSignOut />}
      />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}

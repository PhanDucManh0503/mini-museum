import { Suspense } from "react";
import { isAdmin, waitsForAdmin } from "@/lib/auth/roles";
import { getCurrentProfile } from "@/lib/auth/session";
import { AccountTabs } from "./account-tabs";

/**
 * A signed-in person's own pages (/account): the exhibition's header stays on top, with the student's corner and its
 * tabs under it. Admins work in their own area (src/app/admin) and are sent there; a teacher still waiting for admin
 * rights (P3.12) has no tabs, only the waiting page.
 */
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <>
      <Suspense fallback={null}>
        <StudentTabs />
      </Suspense>
      {children}
    </>
  );
}

async function StudentTabs() {
  const profile = await getCurrentProfile();
  if (!profile || isAdmin(profile) || waitsForAdmin(profile)) return null;
  return <AccountTabs />;
}

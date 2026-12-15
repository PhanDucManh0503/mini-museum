import { AccountTabs } from "./account-tabs";

/**
 * A signed-in person's own pages (/account): the exhibition's header stays on top, with the student's corner and its
 * tabs under it. Admins work in their own area (src/app/admin); this is only their personal page.
 */
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <>
      <AccountTabs />
      {children}
    </>
  );
}

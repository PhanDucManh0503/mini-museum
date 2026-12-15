"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** How often the waiting page asks again whether the rights were granted. */
const EVERY_MS = 15_000;

/**
 * On the teacher's waiting page (P3.12): reloads the page's data now and then, and when the tab comes back into view.
 * The page itself sends an admin to /admin (requireStudentCorner), so once the super admin grants the rights the
 * teacher is taken to the admin area without typing an address or signing in again.
 */
export function Recheck() {
  const router = useRouter();
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(again, EVERY_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [router]);
  return null;
}

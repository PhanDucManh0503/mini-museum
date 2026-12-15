"use client";

import { useLinkStatus } from "next/link";

/**
 * A small spinner inside a <Link>, shown while the page it leads to is on its way, so a click on a slow page (the
 * admin area reads the database before it shows) answers at once. Always rendered at the same size and only faded in,
 * so nothing around it moves. Must sit inside the Link.
 */
export function LinkPending({ className = "size-4" }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`${className} inline-block shrink-0 rounded-full border-2 border-current border-r-transparent transition-opacity ${pending ? "animate-spin opacity-70" : "opacity-0"}`}
    />
  );
}

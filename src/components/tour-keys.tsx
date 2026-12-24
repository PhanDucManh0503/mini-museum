"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** What has its own use for the arrow keys: fields, a playing recording, a slider, an open dialog. */
const USES_ARROWS = "input, textarea, select, [contenteditable=true], audio, video, dialog, [role=slider]";

/** Left/right arrow keys move through the tour, unless something on the page has its own use for them. */
export function TourKeys({ prev, next }: { prev: string | null; next: string | null }) {
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(USES_ARROWS) || document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowLeft" && prev) router.push(prev);
      if (e.key === "ArrowRight" && next) router.push(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next, router]);

  return null;
}

"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

/**
 * Full screen for the 3D room.
 * - Where the browser allows it (computers, Android, iPad): the browser's own full screen, of the room only.
 * - iPhone Safari only lets videos go full screen: the room covers the whole page instead, site header included
 *   (`covering`); the browser's own bars stay. Same if the browser refuses the request.
 * Esc, or the same button, leaves either.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [native, setNative] = useState(false);
  const [covering, setCovering] = useState(false);

  useEffect(() => {
    const onChange = () => setNative(ref.current !== null && document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [ref]);

  // The browser handles Esc for its own full screen; this one is ours.
  useEffect(() => {
    if (!covering) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCovering(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [covering]);

  const toggle = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (covering) {
      setCovering(false);
    } else if (document.fullscreenEnabled && typeof element.requestFullscreen === "function") {
      element.requestFullscreen({ navigationUI: "hide" }).catch(() => setCovering(true));
    } else {
      setCovering(true);
    }
  }, [ref, covering]);

  return { full: native || covering, covering, toggle };
}

"use client";

import { useEffect } from "react";

/**
 * Adds one view to a work when its page opens (P3.9 statistics). Once per tab: going back and forth between works
 * counts each once. Only the work's code is sent; the browser keeps a "seen" mark for this tab and nothing else.
 */
export function CountView({ code }: { code: string }) {
  useEffect(() => {
    const seen = `viewed:${code}`;
    try {
      if (sessionStorage.getItem(seen)) return;
      sessionStorage.setItem(seen, "1");
    } catch {
      // Storage blocked (private mode on some phones): count anyway.
    }
    fetch("/api/views", { method: "POST", body: code, keepalive: true }).catch(() => undefined);
  }, [code]);
  return null;
}

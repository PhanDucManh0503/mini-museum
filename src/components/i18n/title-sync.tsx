"use client";

import { useEffect } from "react";
import { titleIn } from "@/lib/i18n/titles";
import { useLang } from "./use-lang";

/**
 * Keeps the browser tab's title in the interface language. Pages set their titles in Vietnamese (metadata is static);
 * this follows every change Next makes to <title> while moving between pages.
 */
export function TitleSync() {
  const lang = useLang();
  useEffect(() => {
    const apply = () => {
      const next = titleIn(lang, document.title);
      if (next !== document.title) document.title = next;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [lang]);
  return null;
}

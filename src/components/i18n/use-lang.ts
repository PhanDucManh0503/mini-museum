"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_LANG, LANG_STORAGE_KEY, parseLang, type Lang } from "@/lib/i18n/lang";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return () => observer.disconnect();
}

/** The interface language, from <html lang>. Vietnamese on the server and while the page hydrates. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, () => parseLang(document.documentElement.lang), () => DEFAULT_LANG);
}

/** Returns t(vi, en), which picks the text in the current language: for attributes and canvas text. */
export function useT(): (vi: string, en: string) => string {
  const lang = useLang();
  return useCallback((vi: string, en: string) => (lang === "en" ? en : vi), [lang]);
}

/** Shows the page in the language chosen before, for a page on which LANG_SCRIPT (the root layout's) did not run. */
export function restoreLang(): void {
  try {
    document.documentElement.lang = parseLang(localStorage.getItem(LANG_STORAGE_KEY));
  } catch {
    // Storage blocked: Vietnamese, as anywhere else.
  }
}

export function setLang(lang: Lang) {
  document.documentElement.lang = lang;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Storage blocked (private mode in some browsers): the choice lasts until the page is closed.
  }
}

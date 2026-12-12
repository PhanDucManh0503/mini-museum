/**
 * The site's interface comes in Vietnamese (the default) and English. Only the interface: works' titles,
 * descriptions and narration stay as the students wrote them.
 *
 * The choice lives in the visitor's browser (localStorage), not in the address: links inside printed QR codes stay
 * the same, and every page stays cached as one static page. The page carries both languages (see <T>), and
 * <html lang> picks the one shown; LANG_SCRIPT sets it before the first paint, so there is no flash of Vietnamese.
 */
export const LANGS = ["vi", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "vi";
export const LANG_STORAGE_KEY = "lang";

export function parseLang(value: unknown): Lang {
  return value === "en" ? "en" : DEFAULT_LANG;
}

/** One piece of interface text in both languages. */
export type Text<T = string> = { vi: T; en: T };

export function pick<T>(lang: Lang, text: Text<T>): T {
  return text[lang];
}

/** Runs in <head> before the page paints: shows the language the visitor chose last time. */
export const LANG_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(LANG_STORAGE_KEY)})==="en")document.documentElement.lang="en"}catch(e){}`;

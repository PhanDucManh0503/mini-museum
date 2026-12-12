"use client";

import { T } from "./t";
import { setLang, useLang, useT } from "./use-lang";

/** Switches the interface between Vietnamese and English, at once and without reloading; remembered on this device. */
export function LanguageSwitch() {
  const lang = useLang();
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === "en" ? "vi" : "en")}
      // The name starts with the letters on the button, so voice control ("click EN") finds it.
      aria-label={t("EN: Switch to English", "VI: Chuyển sang tiếng Việt")}
      className="shrink-0 rounded-full border border-ink/15 px-2 py-1 text-xs font-semibold text-ink-soft transition hover:bg-wall-deep hover:text-ink"
    >
      <T vi="EN" en="VI" />
    </button>
  );
}

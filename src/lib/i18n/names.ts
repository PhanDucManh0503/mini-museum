import { THEMES } from "../artworks/schema";
import type { Lang, Text } from "./lang";

const FIXED = new Map<string, string>([
  ["Sảnh chính", "Main hall"],
  ["Tranh khác", "Other works"],
  ...THEMES.map((t) => [t.label, t.en] as [string, string]),
]);

/**
 * A room or collection name built by the exhibition layout ("Sảnh chính", "Khu Game", "G.1 · Genshin Impact",
 * "Chân dung II", "Tranh khác III") in English. Collection names (a game or anime's title) are kept as they are.
 */
export function nameInEnglish(name: string): string {
  return name
    .split(" · ")
    .map((part) => {
      const [, section, base, number = ""] = /^(Khu )?(.+?)( [IVXL]+)?$/.exec(part) ?? [];
      if (!base) return part;
      const english = FIXED.get(base) ?? base;
      return section ? `${english} section${number}` : `${english}${number}`;
    })
    .join(" · ");
}

export function localName(name: string, lang: Lang): string {
  return lang === "en" ? nameInEnglish(name) : name;
}

export function nameText(name: string): Text {
  return { vi: name, en: nameInEnglish(name) };
}

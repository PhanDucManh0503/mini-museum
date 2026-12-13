import { SITE_TAGLINE, SITE_TAGLINE_EN } from "../site";
import type { Lang } from "./lang";

/** Parts of browser tab titles set by the pages' metadata, in both languages. */
const PARTS: [vi: string, en: string][] = [
  [SITE_TAGLINE, SITE_TAGLINE_EN],
  ["Triển lãm", "Exhibition"],
  ["Phòng tranh 3D", "3D gallery"],
  ["Tham quan theo tour", "Guided tour"],
  ["Tác phẩm không còn trưng bày", "Work no longer on display"],
  ["In nhãn tranh", "Print labels"],
  ["Thử nghiệm: quá trình vẽ", "Lab: drawing steps"],
  ["Quản trị", "Admin"],
];

/**
 * A tab title ("Triển lãm · Mini Museum") in the language. Works both ways and leaves unknown parts (a work's title)
 * as they are, so applying it to a title it already changed changes nothing.
 */
export function titleIn(lang: Lang, title: string): string {
  return title
    .split(" · ")
    .map((part) => {
      const pair = PARTS.find(([vi, en]) => part === vi || part === en);
      return pair ? pair[lang === "en" ? 1 : 0] : part;
    })
    .join(" · ");
}

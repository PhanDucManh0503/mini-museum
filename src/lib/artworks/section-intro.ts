/**
 * What visitors read about a section (DB.12) on the home page's cards and the gallery's section view, in both
 * languages. Pure: no server code.
 */
import type { Text } from "../i18n/lang.ts";
import type { Section } from "./sections.ts";

/** The section's intro, or null without one. Written in one language only, it is shown in that one for both. */
export function sectionIntro(section: Pick<Section, "intro" | "introEn">): Text | null {
  const vi = section.intro ?? section.introEn;
  const en = section.introEn ?? section.intro;
  return vi && en ? { vi, en } : null;
}

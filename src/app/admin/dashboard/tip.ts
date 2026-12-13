import type { Tone } from "@/lib/admin/stats/thresholds";

/** What a mark shows on hover or focus: its name, then one "label · value" line per number. */
export type Tip = {
  title: string;
  sub?: string;
  /** [label, value, tone?]: the first line is the main number; a tone adds the coloured dot of its judgement. */
  rows: [string, string, Tone?][];
  hint?: string;
};

/** Serialised onto a mark as `data-tip`; the layer reads it back. */
export function tipAttr(tip: Tip): string {
  return JSON.stringify(tip);
}

/** On a chart's container: hovering or focusing one `data-mark` fades the others, so the one in hand stands out. */
export const MARKS_FADE =
  "[&:has([data-mark]:hover)_[data-mark]:not(:hover)]:opacity-20 [&:has([data-mark]:focus-visible)_[data-mark]:not(:focus-visible)]:opacity-20";

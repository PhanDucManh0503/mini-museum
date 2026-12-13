/**
 * The check behind every AI text on the admin pages (P4.6, P4.7): the AI may reword what the server worked out, never
 * count. A text whose numbers are not all in its sources is not shown.
 */

/**
 * The numbers written in a text, as they read: "1,234" and "1234" are the same, "40.6%" is 40.6. Digits inside a
 * title such as "Go Beyond 2" or a date count too, which is fine: they are in the sources as well.
 */
export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[.,]+$/, "").replace(/,(?=\d{3}\b)/g, ""));
}

/** Whether every number in `text` is written somewhere in `sources`: quoted, not added up, rounded or guessed. */
export function onlyNumbersFrom(text: string, sources: string[]): boolean {
  const known = new Set(numbersIn(sources.join(" ")));
  return numbersIn(text).every((n) => known.has(n));
}

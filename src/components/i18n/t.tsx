import type { ReactNode } from "react";

/**
 * Interface text in both languages; CSS in globals.css shows the one <html lang> names. Works in server and client
 * components alike, and the right language is there from the first paint. For text that is not on screen (aria-label,
 * placeholder, alt, title) or that is drawn on a canvas, use useT() from ./use-lang instead.
 */
export function T({
  vi,
  en,
  as: Tag = "span",
  className,
}: {
  vi: ReactNode;
  en: ReactNode;
  /** "div" around blocks such as paragraphs. */
  as?: "span" | "div";
  className?: string;
}) {
  return (
    <>
      <Tag data-t="vi" className={className}>
        {vi}
      </Tag>
      <Tag data-t="en" lang="en" className={className}>
        {en}
      </Tag>
    </>
  );
}

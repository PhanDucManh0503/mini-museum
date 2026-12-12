import { T } from "./t";

/**
 * Hidden text that names an element through aria-labelledby={id}, in the interface language: a server component
 * cannot pick an aria-label by language, and the hidden language's span is left out of the name.
 */
export function SrName({ id, vi, en }: { id: string; vi: string; en: string }) {
  return (
    <span id={id} className="sr-only">
      <T vi={vi} en={en} />
    </span>
  );
}

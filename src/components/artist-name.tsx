import { T } from "@/components/i18n/t";
import { artistNameIn } from "@/lib/artworks/schema";

/** The artist as a page shows them: their display name, or that they are not named, in the interface's language. */
export function ArtistName({ name }: { name: string }) {
  const en = artistNameIn("en", name);
  return en === name ? name : <T vi={name} en={en} />;
}

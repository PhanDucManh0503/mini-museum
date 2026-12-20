import Image from "next/image";
import type { SectionCover } from "@/lib/artworks/section-cover";

/**
 * A section's picture (sectionCover, DB.12), filling its positioned box. Decorative (empty alt): the section's name is
 * always next to it, and a work's title read out there would only repeat what its own page says.
 */
export function SectionPicture({ cover, sizes }: { cover: SectionCover; sizes: string }) {
  if (!cover) return null;
  return (
    <Image
      src={cover.kind === "work" ? cover.artwork.imageUrl : cover.url}
      alt=""
      fill
      sizes={sizes}
      // Works are mostly portraits with the face near the top: keep it in a landscape crop.
      className={cover.kind === "work" ? "object-cover object-[50%_25%]" : "object-cover"}
    />
  );
}

import type { Metadata } from "next";
import { Gallery3DLoader } from "@/components/gallery-3d/loader";
import { T } from "@/components/i18n/t";
import { getExhibitionOrder, listPalettes } from "@/lib/artworks/repository";

export const metadata: Metadata = {
  title: "Phòng tranh 3D",
  description: "Dạo quanh phòng tranh 3D như đang ở triển lãm thật: đến gần từng bức tranh, nghe thuyết minh, đi theo tour.",
};

export default async function Gallery3DPage() {
  // Hung in the same order as the numbered labels of the real exhibition: the tour first, then the rest.
  const [order, palettes] = await Promise.all([getExhibitionOrder(), listPalettes()]);
  const entries = order.map(({ artwork, note, noteEn, closing }) => ({ artwork, note, noteEn, closing }));
  // The 3D view fills the screen below the header: 57px = header (56px) + its 1px border.
  // data-fullscreen hides the site footer (globals.css), so the page never scrolls under the canvas.
  return (
    <div data-fullscreen className="h-[calc(100dvh-57px)] min-h-[300px]">
      <h1 className="sr-only">
        <T vi="Phòng tranh 3D" en="3D gallery" />
      </h1>
      <Gallery3DLoader entries={entries} palettes={palettes} />
    </div>
  );
}

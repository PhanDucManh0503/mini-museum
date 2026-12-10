import type { Metadata } from "next";
import { Gallery3DLoader } from "@/components/gallery-3d/loader";
import { getTour, listArtworks } from "@/lib/artworks/repository";

export const metadata: Metadata = {
  title: "Phòng tranh 3D",
  description: "Dạo quanh phòng tranh 3D như đang ở triển lãm thật: đến gần từng bức tranh, nghe thuyết minh, đi theo tour.",
};

/** Works in tour order first (so walking the hall follows the tour), then any other approved works. */
async function loadEntries() {
  const [tour, all] = await Promise.all([getTour(), listArtworks()]);
  const inTour = new Set(tour.stops.map((s) => s.artwork.code));
  return [
    ...tour.stops.map((s) => ({ artwork: s.artwork, note: s.note })),
    ...all.filter((a) => !inTour.has(a.code)).map((artwork) => ({ artwork })),
  ];
}

export default async function Gallery3DPage() {
  const entries = await loadEntries();
  // The 3D view fills the screen below the header: 57px = header (56px) + its 1px border.
  // data-fullscreen hides the site footer (globals.css), so the page never scrolls under the canvas.
  return (
    <div data-fullscreen className="h-[calc(100dvh-57px)] min-h-[300px]">
      <h1 className="sr-only">Phòng tranh 3D</h1>
      <Gallery3DLoader entries={entries} />
    </div>
  );
}

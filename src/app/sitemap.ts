import type { MetadataRoute } from "next";
import { listArtworks } from "@/lib/artworks/repository";
import { artworkPath, siteUrl } from "@/lib/site";

/** Public pages for search engines. Tour steps are left out: each repeats a work that is listed under /artworks. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const artworks = await listArtworks();
  const pages = ["/", "/gallery", "/gallery/3d", "/tour", "/rules"].map((path) => ({ url: `${base}${path}` }));
  return [
    ...pages,
    ...artworks.map((a) => ({
      url: `${base}${artworkPath(a.code)}`,
      lastModified: a.createdAt,
      images: [`${base}${a.imageUrl}`],
    })),
  ];
}

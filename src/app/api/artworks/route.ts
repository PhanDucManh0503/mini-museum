import type { NextRequest } from "next/server";
import { listArtworks, listMediums, listSections } from "@/lib/artworks/repository";

/** GET /api/artworks?theme=<theme id>&medium=<medium id>&q=<search text>: approved works, newest first. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const themeParam = params.get("theme");
  const mediumParam = params.get("medium");
  const q = params.get("q")?.slice(0, 100) ?? undefined;

  const [sections, mediums] = await Promise.all([listSections(), listMediums()]);
  const isThemeId = (id: string) => sections.some((s) => s.id === id);
  const isListedMedium = (id: string) => mediums.some((m) => m.id === id);
  if (themeParam && !isThemeId(themeParam)) {
    return Response.json({ error: "invalid_theme" }, { status: 400 });
  }
  if (mediumParam && !isListedMedium(mediumParam)) {
    return Response.json({ error: "invalid_medium" }, { status: 400 });
  }
  const theme = themeParam && isThemeId(themeParam) ? themeParam : undefined;
  const medium = mediumParam && isListedMedium(mediumParam) ? mediumParam : undefined;

  const artworks = await listArtworks({ theme, medium, q });
  return Response.json({ artworks });
}

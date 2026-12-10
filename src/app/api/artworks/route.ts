import type { NextRequest } from "next/server";
import { listArtworks } from "@/lib/artworks/repository";
import { isThemeId } from "@/lib/artworks/schema";

/** GET /api/artworks?theme=<theme id>&q=<search text>: approved works, newest first. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const themeParam = params.get("theme");
  const q = params.get("q")?.slice(0, 100) ?? undefined;

  if (themeParam && !isThemeId(themeParam)) {
    return Response.json({ error: "invalid_theme" }, { status: 400 });
  }
  const theme = themeParam && isThemeId(themeParam) ? themeParam : undefined;

  const artworks = await listArtworks({ theme, q });
  return Response.json({ artworks });
}

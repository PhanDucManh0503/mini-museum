import type { NextRequest } from "next/server";
import { getArtworkByCode } from "@/lib/artworks/repository";

/**
 * GET /api/artworks/<code>
 * 200 with the work, 410 if it was hidden or removed, 404 if it does not exist or is not public.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/artworks/[code]">) {
  const { code } = await ctx.params;
  const result = await getArtworkByCode(code);

  switch (result.kind) {
    case "found":
      return Response.json({ artwork: result.artwork });
    case "unavailable":
      return Response.json({ error: "unavailable", reason: result.reason }, { status: 410 });
    case "not_found":
      return Response.json({ error: "not_found" }, { status: 404 });
  }
}

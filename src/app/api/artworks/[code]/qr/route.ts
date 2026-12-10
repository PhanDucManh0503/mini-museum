import type { NextRequest } from "next/server";
import QRCode from "qrcode";
import { getArtworkByCode } from "@/lib/artworks/repository";
import { artworkPath, siteUrl } from "@/lib/site";

/**
 * GET /api/artworks/<code>/qr?format=svg|png&download=1
 * The QR code that opens the work's page. PNG is 1024 px, large enough to print beside the painting.
 * Only works currently on display get a code.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/artworks/[code]/qr">) {
  const { code } = await ctx.params;
  const result = await getArtworkByCode(code);
  if (result.kind !== "found") {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const format = request.nextUrl.searchParams.get("format") === "png" ? "png" : "svg";
  const download = request.nextUrl.searchParams.get("download") === "1";
  const url = `${siteUrl(request.url)}${artworkPath(code)}`;

  const headers = new Headers({ "Cache-Control": "public, max-age=3600" });
  if (download) {
    headers.set("Content-Disposition", `attachment; filename="qr-${code}.${format}"`);
  }

  if (format === "png") {
    const png = await QRCode.toBuffer(url, { type: "png", width: 1024, margin: 2, errorCorrectionLevel: "M" });
    headers.set("Content-Type", "image/png");
    return new Response(new Uint8Array(png), { headers });
  }

  const svg = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  headers.set("Content-Type", "image/svg+xml; charset=utf-8");
  return new Response(svg, { headers });
}

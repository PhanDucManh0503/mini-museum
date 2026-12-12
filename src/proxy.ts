import { NextResponse, type NextRequest } from "next/server";
import { artworkPageExists, tourStepExists } from "@/lib/artworks/repository";

/**
 * A wrong work code or tour step must answer a real 404, before the page starts streaming: with Cache Components the
 * page's own notFound() comes after a 200 has been sent (node_modules/next/dist/docs/app/api-reference/file-conventions/
 * loading.md, "Status codes"). A printed QR code that points nowhere then shows up as a 404 in logs and search tools.
 * Unknown paths are rewritten to a path no route matches, which renders src/app/not-found.tsx with a 404.
 */
export const config = { matcher: ["/artworks/:code", "/tour/:step"] };

const NOT_FOUND = "/khong-tim-thay";

export async function proxy(request: NextRequest) {
  const [, kind, id] = request.nextUrl.pathname.split("/");
  // The matcher also catches the works' image files (public/artworks/<code>.webp): those are not pages.
  if (id.includes(".")) return;
  const exists = kind === "artworks" ? await artworkPageExists(id) : await tourStepExists(id);
  if (!exists) return NextResponse.rewrite(new URL(NOT_FOUND, request.url));
}

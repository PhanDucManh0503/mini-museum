export const SITE_NAME = "Mini Museum";
export const SITE_TAGLINE = "Phòng tranh trực tuyến của học sinh";
export const SITE_TAGLINE_EN = "An online gallery of students' art";

/**
 * The public address printed inside QR codes. Set NEXT_PUBLIC_SITE_URL in production so printed codes
 * always point at the real domain. Without it, the address the request came in on is used, which lets
 * a phone on the same Wi-Fi scan codes from the dev server (http://<LAN IP>:3000).
 * On Vercel without it, absolute links (link previews, sitemap) fall back to the project's production domain,
 * which Vercel sets as VERCEL_PROJECT_PRODUCTION_URL; otherwise Zalo and Facebook would be sent to localhost.
 */
export function siteUrl(requestUrl?: string): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  if (requestUrl) return new URL(requestUrl).origin;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export function artworkPath(code: string): string {
  return `/artworks/${code}`;
}

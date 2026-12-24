import type { NextConfig } from "next";

const SECURITY_HEADERS = [
  // No other site may show these pages in a frame, where it could trick an admin into clicking (X-Frame-Options: the
  // same for old browsers). No plugins, and no <base> that would send links elsewhere.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  // Files are only what their content type says: an uploaded picture never runs as a script.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Other sites learn at most the domain a visitor came from, never the page.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The microphone is for students recording their introduction (3D.7); the site uses none of the others.
  { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  // F12 shows only minified code: no source maps in the browser (the default, kept on purpose) and no
  // "X-Powered-By: Next.js" header.
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  partialPrefetching: true,
  // Old addresses still lead somewhere: the label sheet moved into the admin area (admins only), and the statistics
  // page became the admin home (its ?ky= period comes along).
  async redirects() {
    return [
      { source: "/labels", destination: "/admin/labels", permanent: false },
      { source: "/admin/stats", destination: "/admin", permanent: false },
    ];
  },
  // For every answer. Scripts are not restricted here: a strict script policy needs a nonce per request, which the
  // cached pages cannot have.
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // On Vercel every new (image, width) pair is one paid transformation (5,000 a month on Hobby), so the
  // site uses few widths and keeps the results for a month: about 4 per artwork instead of up to 15.
  images: {
    deviceSizes: [640, 1080, 1600],
    imageSizes: [256],
    // With a database, not the sample's pictures (public/artworks): src/proxy.ts closes them, and a resized copy must
    // not open them again.
    localPatterns: process.env.NEXT_PUBLIC_SUPABASE_URL
      ? [{ pathname: "/_next/static/media/**" }, { pathname: "/demo/**" }]
      : undefined,
    minimumCacheTTL: 60 * 60 * 24 * 31,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "nrqfutseziqtqknyxefc.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

import type { NextConfig } from "next";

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
  // On Vercel every new (image, width) pair is one paid transformation (5,000 a month on Hobby), so the
  // site uses few widths and keeps the results for a month: about 4 per artwork instead of up to 15.
  images: {
    deviceSizes: [640, 1080, 1600],
    imageSizes: [256],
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

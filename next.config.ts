import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
      {
        protocol: "https",
        hostname: "placehold.co",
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

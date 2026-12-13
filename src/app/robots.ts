import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // /lab holds experiments and /admin (with the label sheet) is for organisers: both are also marked noindex on the
    // page itself.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/lab/", "/admin"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}

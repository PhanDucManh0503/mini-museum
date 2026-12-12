import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // /labels is the print sheet and /lab holds experiments: both are also marked noindex on the page itself.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/labels", "/lab/"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}

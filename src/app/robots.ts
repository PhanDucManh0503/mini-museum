import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // /labels is the print sheet, /lab holds experiments and /admin is for organisers: all are also marked noindex
    // on the page itself.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/labels", "/lab/", "/admin"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}

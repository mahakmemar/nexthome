import type { MetadataRoute } from "next";
import { publicSeoSite, SEO_ORIGIN } from "@/lib/seo";
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!publicSeoSite()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    // Account/auth/posting pages must be crawlable so Google can read noindex.
    // Authentication still controls access; private invite/admin paths stay blocked.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/ads/*/edit", "/admin", "/welcome", "/designs/"] },
    sitemap: `${SEO_ORIGIN}/sitemap.xml`,
  };
}

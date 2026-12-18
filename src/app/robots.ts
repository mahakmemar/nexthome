import type { MetadataRoute } from "next";
import { publicSeoSite, SEO_ORIGIN } from "@/lib/seo";
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!publicSeoSite()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/ads/*/edit", "/admin", "/account", "/my-ads", "/post", "/welcome", "/login", "/signup", "/email-sign-in", "/forgot-password", "/reset-password", "/designs/"] },
    sitemap: `${SEO_ORIGIN}/sitemap.xml`,
  };
}

import type { MetadataRoute } from "next";
import { localLandingPages, LOCAL_GUIDES_REVIEWED } from "@/content/local-landing-pages";
import { SEO_ORIGIN } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SEO_ORIGIN}/` },
    { url: `${SEO_ORIGIN}/ads` },
    ...localLandingPages.map(page => ({ url: `${SEO_ORIGIN}/${page.slug}`, lastModified: LOCAL_GUIDES_REVIEWED })),
  ];
}

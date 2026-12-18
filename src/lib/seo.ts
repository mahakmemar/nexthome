import type { Metadata } from "next";
import type { LocalLandingPage } from "@/content/local-landing-pages";

export const SEO_ORIGIN = "https://theswapcommunity.com";

/** Previews and simulation must not become a competing copy of the public site. */
export function publicSeoSite(env: { NODE_ENV?: string; APP_URL?: string; SIMULATE?: string } = process.env) {
  if (env.NODE_ENV !== "production" || env.SIMULATE === "1") return false;
  try { return new URL(env.APP_URL || "").origin === SEO_ORIGIN; } catch { return false; }
}

export function googleSiteVerification(raw = process.env.GOOGLE_SITE_VERIFICATION) {
  const token = raw?.trim();
  return token && /^[A-Za-z0-9_-]{1,256}$/.test(token) ? token : undefined;
}

export function localLandingMetadata(page: LocalLandingPage): Metadata {
  const url = `${SEO_ORIGIN}/${page.slug}`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: "SwapCommunity", locale: "en_CA", title: page.title, description: page.description, url },
    twitter: { card: "summary", title: page.title, description: page.description },
  };
}

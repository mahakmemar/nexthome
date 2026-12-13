// Public configuration only. Report credentials remain in google-analytics.ts.
export const DEFAULT_GA4_MEASUREMENT_ID = "G-BCTXGYZPM4";

export function trackingMeasurementId(env: { NODE_ENV?: string; SIMULATE?: string; GA4_MEASUREMENT_ID?: string }) {
  if (env.NODE_ENV !== "production" || env.SIMULATE === "1") return null;
  // The production stream is active by default; an explicit empty override disables it.
  const id = env.GA4_MEASUREMENT_ID?.trim() ?? DEFAULT_GA4_MEASUREMENT_ID;
  return /^G-[A-Z0-9]+$/.test(id) ? id : null;
}

export function analyticsPage(path: string) {
  const titles: Record<string, string> = { "/": "SwapCommunity", "/ads": "Browse listings | SwapCommunity", "/privacy": "Privacy | SwapCommunity" };
  if (titles[path]) return { path, title: titles[path] };
  if (/^\/ads\/[a-zA-Z0-9_-]+$/.test(path)) return { path, title: "Listing | SwapCommunity" };
  return null;
}

export function analyticsHost(hostname: string) {
  return hostname === "theswapcommunity.com" || hostname === "www.theswapcommunity.com";
}

export function analyticsReferrer(value: string) {
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol)) return "";
    // Only public internal paths; external referrers contribute their origin.
    if (!analyticsHost(url.hostname)) return url.origin;
    const page = analyticsPage(url.pathname);
    return page ? `${url.origin}${page.path}` : "";
  } catch { return ""; }
}

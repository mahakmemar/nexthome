"use client";

import { analyticsHost, analyticsPage, analyticsReferrer } from "./analytics-tracking";

/** Best effort analytics: sharing never depends on Google being available. */
export function trackFacebookShare(listingUrl: string) {
  try {
    if (!analyticsHost(window.location.hostname) || !analyticsPage(window.location.pathname) || navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    const url = new URL(listingUrl);
    const id = /^\/ads\/([a-zA-Z0-9_-]+)$/.exec(url.pathname)?.[1];
    if (!id || !analyticsHost(url.hostname) || url.protocol !== "https:" || url.username || url.password || url.port) return;
    const browser = window as Window & { gtag?: (...args: unknown[]) => void };
    browser.gtag?.("event", "share", {
      method: "Facebook", content_type: "listing", item_id: id,
      page_location: `${url.origin}${url.pathname}`, page_title: "Listing | SwapCommunity",
      page_referrer: analyticsReferrer(document.referrer),
    });
  } catch { /* Ad blockers and unavailable analytics must not interrupt navigation. */ }
}

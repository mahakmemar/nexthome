"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { analyticsHost, analyticsPage, analyticsReferrer } from "@/lib/analytics-tracking";

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

export function GoogleAnalyticsTracking({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();
  const [loadTag, setLoadTag] = useState(false);
  const initialized = useRef(false);
  const previousPath = useRef<string | null>(null);

  useEffect(() => {
    const browser = window as AnalyticsWindow;
    if (!analyticsHost(window.location.hostname) || navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    const page = analyticsPage(pathname);
    // Keep private screens out of analytics after client-side navigation too.
    Object.assign(browser, { [`ga-disable-${measurementId}`]: !page });
    if (!page) { previousPath.current = null; return; }
    browser.dataLayer ??= [];
    browser.gtag ??= function () {
      // The Google tag's command queue uses arguments objects.
      // eslint-disable-next-line prefer-rest-params
      browser.dataLayer!.push(arguments);
    };
    const location = `${window.location.origin}${page.path}`;
    const referrer = previousPath.current ? `${window.location.origin}${previousPath.current}` : analyticsReferrer(document.referrer);
    // Migrated Google tags can initialize before the config command. Apply
    // these defaults globally too, so they cannot send an automatic page view.
    browser.gtag("set", {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: location,
      page_title: page.title,
      page_referrer: referrer,
    });
    if (!initialized.current) {
      browser.gtag("js", new Date());
      browser.gtag("config", measurementId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
      initialized.current = true;
      setLoadTag(true);
    }
    if (previousPath.current === page.path) return;
    browser.gtag("event", "page_view", { send_to: measurementId, page_location: location, page_title: page.title, page_referrer: referrer });
    previousPath.current = page.path;
  }, [pathname, measurementId]);

  return loadTag ? <Script id="google-analytics-tag" src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" /> : null;
}

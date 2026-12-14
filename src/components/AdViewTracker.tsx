"use client";

import { recordVisibleAd } from "@/lib/pickup-funnel-client";
import { useEffect } from "react";

/** Count actual visible detail pages, never server renders or link prefetches. */
export function AdViewTracker({ adId }: { adId: string }) {
  useEffect(() => {
    let sent = false;
    function record() {
      if (sent || document.visibilityState !== "visible") return;
      sent = true;
      recordVisibleAd(adId);
    }
    // The delay also prevents Strict Mode's discarded effect from counting a view.
    const timer = setTimeout(record, 0);
    document.addEventListener("visibilitychange", record);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", record); };
  }, [adId]);
  return null;
}

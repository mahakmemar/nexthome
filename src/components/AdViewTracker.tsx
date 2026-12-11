"use client";

import { useEffect } from "react";

/** Count actual visible detail pages, never server renders or link prefetches. */
export function AdViewTracker({ adId }: { adId: string }) {
  useEffect(() => {
    let sent = false;
    function record() {
      if (sent || document.visibilityState !== "visible") return;
      sent = true;
      void fetch(`/api/ads/${encodeURIComponent(adId)}/view`, { method: "POST", keepalive: true }).catch(() => {});
    }
    // The delay also prevents Strict Mode's discarded effect from counting a view.
    const timer = setTimeout(record, 0);
    document.addEventListener("visibilitychange", record);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", record); };
  }, [adId]);
  return null;
}
